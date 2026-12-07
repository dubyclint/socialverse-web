import { requireUser } from '~/server/utils/auth'
import { pendingUsernameRequest } from '~/server/utils/username-change'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  return { request: await pendingUsernameRequest(user.id) }
})
