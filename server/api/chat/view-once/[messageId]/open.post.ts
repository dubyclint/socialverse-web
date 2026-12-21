import { requireAuth } from '~/server/gateway/auth/auth-bouncer'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { requireUuid } from '~/server/utils/input'
import { chatAudience, getSocketServer } from '~/server/utils/socket-hub'
import { VIEW_ONCE_BUCKET, VIEW_ONCE_URL_SECONDS, viewOnceOf } from '~/server/utils/view-once'

/** Grace period after the last recipient opens it, so a video can finish streaming before the file is deleted. */
const BURN_AFTER_MS = 3 * 60_000

/**
 * Recipient-only, single use: the view is recorded first (a second call gets 410), and only then is a
 * short-lived signed URL to the private file issued.
 */
export default defineEventHandler(async (event) => {
  const user = await requireAuth(event)
  const messageId = requireUuid(getRouterParam(event, 'messageId'), 'message id')
  const db = getServiceClient()

  const { data: msg } = await db.from('chat_messages')
    .select('id, room_id, sender_id, metadata, is_view_once, view_once_burned_at, viewed_at, deleted_at, expires_at')
    .eq('id', messageId).maybeSingle()
  if (!msg?.is_view_once || msg.deleted_at) throw createError({ statusCode: 404, statusMessage: 'Message not found' })
  if (msg.expires_at && new Date(msg.expires_at).getTime() <= Date.now()) throw createError({ statusCode: 410, statusMessage: 'This media has expired' })
  if (msg.sender_id === user.id) throw createError({ statusCode: 403, statusMessage: 'View once media can only be opened by the recipient' })

  const { data: members } = await db.from('chat_room_members').select('user_id').eq('room_id', msg.room_id)
  const memberIds = (members ?? []).map(m => m.user_id)
  if (!memberIds.includes(user.id)) throw createError({ statusCode: 403, statusMessage: 'Not a member of this chat' })

  const media = viewOnceOf(msg.metadata)
  if (!media?.path || msg.view_once_burned_at) throw createError({ statusCode: 410, statusMessage: 'This media has already been opened' })
  // Metadata is sender-editable; only files the sender uploaded into this chat's folder are ever signed.
  if (!media.path.startsWith(`${msg.room_id}/${msg.sender_id}/`) || media.path.includes('..')) {
    throw createError({ statusCode: 404, statusMessage: 'Message not found' })
  }

  const { error: viewError } = await db.from('chat_message_views').insert({ message_id: msg.id, user_id: user.id })
  if (viewError) throw createError({ statusCode: 410, statusMessage: 'You have already opened this media' })

  const now = new Date().toISOString()
  const recipients = memberIds.filter(id => id !== msg.sender_id)
  const { count } = await db.from('chat_message_views').select('user_id', { count: 'exact', head: true }).eq('message_id', msg.id).in('user_id', recipients)
  const allOpened = (count ?? 0) >= recipients.length
  await db.from('chat_messages').update({
    ...(msg.viewed_at ? {} : { viewed_at: now }),
    ...(allOpened ? { view_once_burn_at: new Date(Date.now() + BURN_AFTER_MS).toISOString() } : {})
  }).eq('id', msg.id)

  const { data: signed, error } = await db.storage.from(VIEW_ONCE_BUCKET).createSignedUrl(media.path, VIEW_ONCE_URL_SECONDS[media.kind])
  if (error || !signed?.signedUrl) throw createError({ statusCode: 410, statusMessage: 'This media is no longer available' })

  getSocketServer()?.to(chatAudience(msg.room_id, memberIds)).emit('chat:view-once-opened', { chatId: msg.room_id, messageId: msg.id, userId: user.id })
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return { url: signed.signedUrl, kind: media.kind, expiresIn: VIEW_ONCE_URL_SECONDS[media.kind] }
})
