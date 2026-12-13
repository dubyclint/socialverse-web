// ============================================================================
// FILE: /server/gateway/auth/auth-header.ts
// ============================================================================
import { createHash } from 'node:crypto'
import { createClient, type User } from '@supabase/supabase-js'
import { serverSupabaseClient, serverSupabaseSession, serverSupabaseUser } from '#supabase/server'
import { isMfaPending } from '~/server/utils/mfa'
import { assertNotBanned } from '~/server/utils/staff'
import { useRuntimeConfig } from '#imports'

// Every /api call used to ask Supabase Auth who the token belongs to (5 auth-table reads each).
// A verified token -> user answer is reused for 30 s per instance; bans are still checked per write.
const USER_TTL_MS = 30_000
const userCache = new Map<string, { user: User, until: number }>()
const tokenKey = (token: string) => createHash('sha256').update(token).digest('base64url')
const cachedUser = async (token: string, fetchUser: () => Promise<User | null>): Promise<User | null> => {
  const key = tokenKey(token)
  const hit = userCache.get(key)
  if (hit && hit.until > Date.now()) return hit.user
  const user = await fetchUser()
  if (user) {
    if (userCache.size > 5000) userCache.clear()
    userCache.set(key, { user, until: Date.now() + USER_TTL_MS })
  } else {
    userCache.delete(key)
  }
  return user
}
/** Drop a token's cached user (sign-out). */
export const forgetCachedUser = (token: string | null | undefined) => { if (token) userCache.delete(tokenKey(token)) }

const BAN_EXEMPT = ['/api/auth/', '/api/account', '/api/support', '/api/legal']

const publicApiPrefixes = [
  '/api/auth/signup',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/health',
  '/api/public/'
]

/**
 * Resolves the caller for every `/api/**` request from the SSR cookie session
 * or, for native and scripted clients, an `Authorization: Bearer` token. A
 * bearer caller also gets a token-bound Supabase client so RLS sees them.
 */
export default defineEventHandler(async (event) => {
  const path = event.path || ''
  if (!path.startsWith('/api/')) return
  if (publicApiPrefixes.some(p => path.startsWith(p))) return

  let mfaPending = false
  try {
    const session = await serverSupabaseSession(event).catch(() => null)
    let accessToken: string | null = session?.access_token ?? null
    let user: User | null = accessToken ? await cachedUser(accessToken, () => serverSupabaseUser(event).catch(() => null)) : null

    if (!user) {
      const authHeader = getHeader(event, 'authorization') || ''
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
      if (!token) return

      const { url, key } = useRuntimeConfig(event).public.supabase
      const tokenClient = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${token}` } }
      })
      const tokenUser = await cachedUser(token, async () => {
        const { data, error } = await tokenClient.auth.getUser(token)
        return error ? null : data?.user ?? null
      })
      if (!tokenUser) return

      user = tokenUser
      accessToken = token
      event.context._supabaseClient = tokenClient
    } else {
      await serverSupabaseClient(event)
    }
    mfaPending = isMfaPending(user.factors, accessToken)

    event.context.user = {
      id: user.id,
      user_id: user.id,
      sub: user.id,
      email: user.email || null,
      role: user.role || 'user',
      raw: user
    }
    ;(event.context as { accessToken?: string | null }).accessToken = accessToken
  } catch (err: unknown) {
    console.warn('[Auth Middleware] Unable to populate context user:', err instanceof Error ? err.message : err)
  }
  // Password-only session on a 2FA account: only the 2FA step itself is reachable.
  if (mfaPending && !path.startsWith('/api/auth/mfa/')) {
    throw createError({ statusCode: 401, statusMessage: 'Two-factor verification required' })
  }
  // Staff bans (including bans by delegated compliance managers) block every write
  // except signing out, account/data requests and support appeals.
  const uid = (event.context as { user?: { id?: string } }).user?.id
  if (uid && event.method !== 'GET' && event.method !== 'HEAD' && event.method !== 'OPTIONS'
    && !BAN_EXEMPT.some(p => path.startsWith(p)) && !path.endsWith('/view')) {
    await assertNotBanned(uid)
  }
})
