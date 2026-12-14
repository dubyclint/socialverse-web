import { readBody } from 'h3'
import { requireUser } from '~/server/utils/auth'
import { enforceRateLimit } from '~/server/utils/rate-limit'
import { getServiceClient } from '~/server/utils/supabase-admin'

/** Ask admin to hide my Message button from non-PALs (`request`), or withdraw/turn it off (`cancel`). */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  await enforceRateLimit(event, 'message-privacy', { limit: 10, windowMs: 60 * 60_000 }, user.id)
  const body = await readBody<{ action?: string, reason?: string }>(event)
  const db = getServiceClient()
  const now = new Date().toISOString()
  if (body?.action === 'cancel') {
    await db.from('message_privacy_requests' as never).update({ status: 'cancelled', updated_at: now } as never).eq('user_id' as never, user.id as never)
    return { request: { status: 'cancelled' } }
  }
  if (body?.action !== 'request') throw createError({ statusCode: 400, statusMessage: 'Unknown action' })
  const { data: current } = await db.from('message_privacy_requests' as never).select('status').eq('user_id' as never, user.id as never).maybeSingle<{ status: string }>()
  if (current?.status === 'approved' || current?.status === 'pending') return { request: current }
  const row = { user_id: user.id, status: 'pending', reason: String(body.reason ?? '').trim().slice(0, 500) || null, review_note: null, reviewed_by: null, reviewed_at: null, created_at: now, updated_at: now }
  const { error } = await db.from('message_privacy_requests' as never).upsert(row as never, { onConflict: 'user_id' })
  if (error) throw createError({ statusCode: 500, statusMessage: 'Could not send the request' })
  return { request: { status: 'pending' } }
})
