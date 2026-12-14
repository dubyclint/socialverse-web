import { createClient } from '@supabase/supabase-js'
import { requireUser } from '~/server/utils/auth'
import { enforceRateLimit } from '~/server/utils/rate-limit'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { issueWalletUnlock, walletLockMs } from '~/server/utils/wallet-lock'

/** Re-checks the account password and unlocks wallet actions for the user's lock window. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  await enforceRateLimit(event, 'wallet:unlock', { limit: 5, windowMs: 5 * 60_000 }, user.id)
  const password = String((await readBody<{ password?: string }>(event).catch(() => null))?.password || '')
  if (!password || !user.email) throw createError({ statusCode: 400, statusMessage: 'Enter your password' })

  const { url, key } = useRuntimeConfig(event).public.supabase
  const probe = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await probe.auth.signInWithPassword({ email: user.email, password })
  if (error || data.user?.id !== user.id) throw createError({ statusCode: 401, statusMessage: 'Wrong password' })
  // The check created a throwaway session; revoke it so it never appears as another device.
  if (data.session?.access_token) await getServiceClient().auth.admin.signOut(data.session.access_token, 'local').catch(() => {})

  return issueWalletUnlock(user.id, await walletLockMs(user.id))
})
