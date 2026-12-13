import { getQuery } from 'h3'
import { requireUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'

/** Active restrictions I set (optionally for one person). */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const target = String(getQuery(event).userId ?? '')
  let query = getServiceClient().from('chat_contact_restrictions' as never)
    .select('target_id, block_messages, block_voice, block_video, until')
    .eq('owner_id' as never, user.id as never).gt('until' as never, new Date().toISOString() as never)
  if (target) query = query.eq('target_id' as never, target as never)
  const { data } = await query
  return { restrictions: data ?? [] }
})
