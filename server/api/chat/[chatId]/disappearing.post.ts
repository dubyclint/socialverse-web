import { requireAuth } from '~/server/gateway/auth/auth-bouncer'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { requireUuid } from '~/server/utils/input'
import { chatAudience, getSocketServer } from '~/server/utils/socket-hub'
import { DISAPPEARING_SECONDS } from '~/shared/user-settings'

const LABEL: Record<number, string> = { 0: 'off', 86_400: '24 hours', 604_800: '7 days', 5_184_000: '60 days' }

/** Per-chat disappearing timer. Anyone in a one-to-one chat may change it; in groups only admins. */
export default defineEventHandler(async (event) => {
  const user = await requireAuth(event)
  const chatId = requireUuid(getRouterParam(event, 'chatId'), 'chat id')
  const { seconds } = await readBody<{ seconds?: number }>(event)
  const value = Number(seconds)
  if (!Object.values(DISAPPEARING_SECONDS).includes(value)) throw createError({ statusCode: 400, statusMessage: 'Unsupported timer' })

  const db = getServiceClient()
  const [{ data: room }, { data: members }] = await Promise.all([
    db.from('chat_rooms').select('id, is_group_chat, disappearing_seconds').eq('id', chatId).maybeSingle(),
    db.from('chat_room_members').select('user_id, member_role').eq('room_id', chatId)
  ])
  const me = (members ?? []).find(m => m.user_id === user.id)
  if (!room || !me) throw createError({ statusCode: 403, statusMessage: 'Not a member of this chat' })
  if (room.is_group_chat && me.member_role !== 'admin') throw createError({ statusCode: 403, statusMessage: 'Only group admins can change disappearing messages' })
  if ((room.disappearing_seconds ?? 0) === value) return { success: true, seconds: value }

  await db.from('chat_rooms').update({ disappearing_seconds: value || null }).eq('id', chatId)
  const { data: who } = await db.from('user').select('display_name, username').eq('user_id', user.id).maybeSingle()
  const name = who?.display_name || who?.username || 'Someone'
  const text = value ? `${name} turned on disappearing messages. New messages will disappear after ${LABEL[value]}.` : `${name} turned off disappearing messages.`
  const { data: sys } = await db.from('chat_messages').insert({ room_id: chatId, sender_id: user.id, message_text: text, message_type: 'system' }).select('id, created_at').single()

  const io = getSocketServer()
  const audience = chatAudience(chatId, (members ?? []).map(m => m.user_id))
  io?.to(audience).emit('chat:disappearing', { chatId, seconds: value })
  if (sys) io?.to(audience).emit('chat:message', { id: sys.id, chatId, content: text, attachments: [], messageType: 'system', senderId: user.id, senderName: name, timestamp: sys.created_at })
  return { success: true, seconds: value }
})
