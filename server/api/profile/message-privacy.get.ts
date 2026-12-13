import { requireUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'

/** My "PALs only" messaging request and its review status. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const { data } = await getServiceClient().from('message_privacy_requests' as never)
    .select('status, reason, review_note, reviewed_at, created_at').eq('user_id' as never, user.id as never).maybeSingle()
  return { request: data ?? null }
})
