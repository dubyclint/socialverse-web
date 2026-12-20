import { requireAuth } from '~/server/gateway/auth/auth-bouncer'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { requireUuid } from '~/server/utils/input'
import { burnViewOnce } from '~/server/utils/view-once'

/** Viewer closed the media: burn it now if every recipient has opened it (the sweeper covers the rest). */
export default defineEventHandler(async (event) => {
  const user = await requireAuth(event)
  const messageId = requireUuid(getRouterParam(event, 'messageId'), 'message id')
  const db = getServiceClient()
  const { data: seen } = await db.from('chat_message_views').select('user_id').eq('message_id', messageId).eq('user_id', user.id).maybeSingle()
  if (!seen) return { burned: false }
  const { data: msg } = await db.from('chat_messages').select('id, metadata, view_once_burn_at, view_once_burned_at').eq('id', messageId).maybeSingle()
  if (!msg || msg.view_once_burned_at || !msg.view_once_burn_at) return { burned: Boolean(msg?.view_once_burned_at) }
  await burnViewOnce(db, msg.id, msg.metadata)
  return { burned: true }
})
