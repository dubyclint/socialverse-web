import { requireAuth } from '~/server/gateway/auth/auth-bouncer'
import { getServiceClient } from '~/server/utils/supabase-admin'

type Body = { endpoint?: string, keys?: { p256dh?: string, auth?: string }, remove?: boolean } | null

/** Saves (or removes) this browser's Web Push subscription for the signed-in user. */
export default defineEventHandler(async (event) => {
  const user = await requireAuth(event)
  const body = await readBody<Body>(event).catch(() => null)
  const endpoint = typeof body?.endpoint === 'string' ? body.endpoint.trim() : ''
  let host = ''
  try { host = new URL(endpoint).protocol === 'https:' ? new URL(endpoint).host : '' } catch { /* invalid */ }
  if (!host || endpoint.length > 2048) throw createError({ statusCode: 400, statusMessage: 'Invalid subscription' })
  const admin = getServiceClient()
  if (body?.remove) {
    await admin.from('web_push_subscriptions').delete().eq('endpoint', endpoint).eq('user_id', user.id)
    return { success: true }
  }
  const p256dh = String(body?.keys?.p256dh || '')
  const auth = String(body?.keys?.auth || '')
  if (!p256dh || !auth || p256dh.length > 200 || auth.length > 100) throw createError({ statusCode: 400, statusMessage: 'Invalid subscription' })
  // One browser belongs to one account: upsert on endpoint moves it to the current user.
  const { error } = await admin.from('web_push_subscriptions').upsert({ endpoint, user_id: user.id, p256dh, auth }, { onConflict: 'endpoint' })
  if (error) throw createError({ statusCode: 500, statusMessage: 'Could not save subscription' })
  return { success: true }
})
