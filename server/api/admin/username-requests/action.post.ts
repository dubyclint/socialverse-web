import { readBody } from 'h3'
import { logStaffAction, requireStaff } from '~/server/utils/staff'
import { reviewUsernameRequest } from '~/server/utils/username-change'

export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'security')
  const body = (await readBody<{ requestId?: string, action?: string, note?: string }>(event)) ?? {}
  const action = body.action === 'approve' || body.action === 'reject' ? body.action : null
  if (!body.requestId || !action) throw createError({ statusCode: 400, statusMessage: 'requestId and action are required' })
  const note = body.note?.trim() || null
  if (action === 'reject' && !note) throw createError({ statusCode: 400, statusMessage: 'Give a reason to reject' })

  const request = await reviewUsernameRequest(body.requestId, staff.id, action, note)
  await logStaffAction(staff.id, `username_${action}`, 'user', request.user_id, {
    request_id: request.id, old_username: request.old_username, new_username: request.new_username, note
  })
  return { success: true }
})
