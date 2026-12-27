import { logStaffAction, requireStaff } from '~/server/utils/staff'
import { getServiceClient } from '~/server/utils/supabase-admin'

/** Admin: uphold a copyright claim (title taken down, escrowed earnings forfeited) or dismiss it. */
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'compliance')
  const b = await readBody<{ id?: string, action?: string }>(event)
  if (!b?.id || !['uphold', 'dismiss'].includes(String(b.action))) throw createError({ statusCode: 400, statusMessage: 'Unknown action' })
  const db = getServiceClient()
  const { data: claim } = await db.from('media_claims' as never).select('id, title_id, status').eq('id', b.id).maybeSingle()
  const c = claim as { id: string, title_id: string, status: string } | null
  if (!c || c.status !== 'open') throw createError({ statusCode: 404, statusMessage: 'Claim not found or already resolved' })
  const now = new Date().toISOString()
  await db.from('media_claims' as never).update({ status: b.action === 'uphold' ? 'upheld' : 'dismissed', resolved_by: staff.id, resolved_at: now } as never).eq('id', c.id)
  if (b.action === 'uphold') {
    await db.from('media_titles' as never).update({ status: 'taken_down', review_note: 'Copyright claim upheld', reviewed_by: staff.id, updated_at: now } as never).eq('id', c.title_id)
    await db.from('media_earnings' as never).update({ status: 'forfeited' } as never).eq('title_id', c.title_id).eq('status', 'held')
  }
  await logStaffAction(staff.id, `cinema_claim_${b.action}`, 'media_title', c.title_id, { claim: c.id }).catch(() => {})
  return { ok: true }
})
