import { createHmac, timingSafeEqual } from 'node:crypto'
import { createError, getHeader, type H3Event } from 'h3'
import { getServiceClient } from '~/server/utils/supabase-admin'

const DEFAULT_MINUTES = 30
const MAX_MINUTES = 8 * 60
const secret = () => process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || process.env.NUXT_SESSION_PASSWORD || 'viorp-wallet'
const sign = (body: string) => createHmac('sha256', secret()).update(`wallet-unlock.${body}`).digest('base64url')

/** The user's wallet-lock window (their idle setting, 15 min to 8 h). */
export const walletLockMs = async (userId: string): Promise<number> => {
  const { data } = await getServiceClient().from('user_settings').select('general').eq('user_id', userId).maybeSingle()
  const minutes = Number((data as { general?: { idleLogoutMinutes?: number } } | null)?.general?.idleLogoutMinutes) || DEFAULT_MINUTES
  return Math.min(Math.max(minutes, 15), MAX_MINUTES) * 60_000
}

export const issueWalletUnlock = (userId: string, ttlMs: number) => {
  const expiresAt = Date.now() + ttlMs
  const body = `${userId}.${expiresAt}`
  return { token: `${Buffer.from(body).toString('base64url')}.${sign(body)}`, expiresAt }
}

const validUnlock = (token: string, userId: string) => {
  const [b64, mac] = token.split('.')
  if (!b64 || !mac) return false
  const body = Buffer.from(b64, 'base64url').toString()
  const given = Buffer.from(mac, 'base64url')
  const expected = Buffer.from(sign(body), 'base64url')
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false
  const [uid, exp] = body.split('.')
  return uid === userId && Number(exp) > Date.now()
}

/** Newest sign-in time (seconds) recorded in the access token's `amr` claim. */
const lastAuthAt = (accessToken: string | null | undefined): number => {
  try {
    const payload = JSON.parse(Buffer.from(String(accessToken).split('.')[1] || '', 'base64url').toString())
    return Math.max(0, ...((payload.amr ?? []) as { timestamp?: number }[]).map(a => Number(a.timestamp) || 0))
  } catch { return 0 }
}

/**
 * Money leaving the wallet needs a recent password: a sign-in inside the user's lock
 * window, or a wallet-unlock token from /api/wallet/unlock. Idle sessions stay signed in
 * for the social app but cannot withdraw or transfer until the password is entered again.
 */
export const requireRecentAuth = async (event: H3Event, userId: string) => {
  const token = getHeader(event, 'x-wallet-unlock')
  if (token && validUnlock(token, userId)) return
  const signedInAt = lastAuthAt((event.context as { accessToken?: string | null }).accessToken) * 1000
  if (signedInAt && Date.now() - signedInAt < await walletLockMs(userId)) return
  throw createError({ statusCode: 423, statusMessage: 'Wallet locked. Enter your password to continue.' })
}
