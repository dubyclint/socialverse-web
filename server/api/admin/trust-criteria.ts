import { getTrustCriteria, setTrustCriteria } from '~/server/utils/evaluate-trust'

import { requireRole } from '~/server/utils/rbac'
export default defineEventHandler(async (event) => {
  await requireRole(event, getMethod(event) === 'GET' ? 'manager' : 'admin')
  if (event.req.method === 'GET') {
    return getTrustCriteria()
  }

  if (event.req.method === 'POST') {
    const body = await readBody(event)
    setTrustCriteria(body)
    return { success: true }
  }

  throw createError({ statusCode: 405, statusMessage: 'Method not allowed' })
})
