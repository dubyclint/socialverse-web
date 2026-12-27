import { logStaffAction, requireStaff } from '~/server/utils/staff'
import { getServiceClient } from '~/server/utils/supabase-admin'

const NEXT: Record<string, string> = { approve: 'published', reject: 'rejected', takedown: 'taken_down', restore: 'published' }

/** Admin: approve/reject a submission after copyright review, or take down/restore a live title. */
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'compliance')
  const b = await readBody<{ id?: string, action?: string, note?: string }>(event)
  const status = NEXT[String(b?.action)]
  if (!status || !b?.id) throw createError({ statusCode: 400, statusMessage: 'Unknown action' })
  const now = new Date().toISOString()
  const patch: Record<string, unknown> = { status, review_note: String(b.note || '').slice(0, 500) || null, reviewed_by: staff.id, updated_at: now }
  if (b.action === 'approve') patch.published_at = now
  const { error } = await getServiceClient().from('media_titles' as never).update(patch as never).eq('id', b.id)
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  await logStaffAction(staff.id, `cinema_${b.action}`, 'media_title', b.id, { note: patch.review_note }).catch(() => {})
  return { ok: true, status }
})
