import { readBody } from 'h3'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { logStaffAction, requireStaff } from '~/server/utils/staff'

const NEXT: Record<string, { from: string[], to: string }> = {
  approve: { from: ['pending', 'rejected', 'revoked'], to: 'approved' },
  reject: { from: ['pending'], to: 'rejected' },
  revoke: { from: ['approved'], to: 'revoked' }
}

export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'security')
  const body = (await readBody<{ userId?: string, action?: string, note?: string }>(event)) ?? {}
  const step = body.action ? NEXT[body.action] : undefined
  if (!body.userId || !step) throw createError({ statusCode: 400, statusMessage: 'userId and action are required' })
  const note = body.note?.trim() || null
  if (body.action !== 'approve' && !note) throw createError({ statusCode: 400, statusMessage: 'Give a reason' })
  const now = new Date().toISOString()
  const { data, error } = await getServiceClient().from('message_privacy_requests' as never)
    .update({ status: step.to, review_note: note, reviewed_by: staff.id, reviewed_at: now, updated_at: now } as never)
    .eq('user_id' as never, body.userId as never).in('status' as never, step.from as never).select('user_id').maybeSingle()
  if (error) throw createError({ statusCode: 500, statusMessage: 'Action failed' })
  if (!data) throw createError({ statusCode: 409, statusMessage: 'This request has already been handled' })
  await logStaffAction(staff.id, `message_privacy_${body.action}`, 'user', body.userId, { note })
  return { success: true }
})
