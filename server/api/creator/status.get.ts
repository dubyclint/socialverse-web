import { requireUser } from '~/server/utils/auth'
import { isMonetized } from '~/server/utils/monetization'

/** Creator Studio is open to everyone; `monetized` only says whether views earn. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  return { userId: user.id, monetized: await isMonetized(user.id), studio: true }
})
