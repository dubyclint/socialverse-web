import type { SupabaseClient } from '@supabase/supabase-js'

export type ContactKind = 'message' | 'voice' | 'video'

const KIND_COLUMN: Record<ContactKind, 'block_messages' | 'block_voice' | 'block_video'> = {
  message: 'block_messages', voice: 'block_voice', video: 'block_video'
}
const KIND_LABEL: Record<ContactKind, string> = { message: 'messages', voice: 'voice calls', video: 'video calls' }

/**
 * Why `senderId` may not reach `recipientId` this way, or null when allowed. Checked on the
 * server for every message and call, so hiding a button is never the only protection:
 * a block either way, a time-limited restriction set by the recipient, or the recipient's
 * admin-approved "PALs only" messaging.
 */
export const contactRefusal = async (db: SupabaseClient, senderId: string, recipientId: string, kind: ContactKind): Promise<string | null> => {
  if (!senderId || !recipientId || senderId === recipientId) return null
  const pair = `and(blocker_id.eq.${senderId},blocked_id.eq.${recipientId}),and(blocker_id.eq.${recipientId},blocked_id.eq.${senderId})`
  const [{ data: blocks }, { data: restriction }, { data: privacy }] = await Promise.all([
    db.from('user_blocks').select('id').or(pair).limit(1),
    db.from('chat_contact_restrictions').select('block_messages, block_voice, block_video, until')
      .eq('owner_id', recipientId).eq('target_id', senderId).gt('until', new Date().toISOString()).maybeSingle(),
    db.from('message_privacy_requests').select('status').eq('user_id', recipientId).eq('status', 'approved').maybeSingle()
  ])
  if (blocks?.length) return 'You can’t contact this person.'
  if (restriction && (restriction as Record<string, unknown>)[KIND_COLUMN[kind]]) return `This person isn’t accepting ${KIND_LABEL[kind]} from you right now.`
  if (privacy) {
    const { data: pal } = await db.from('pals').select('id').eq('status', 'accepted')
      .or(`and(user_id.eq.${senderId},pal_id.eq.${recipientId}),and(user_id.eq.${recipientId},pal_id.eq.${senderId})`).limit(1)
    if (!pal?.length) return 'This person only accepts messages and calls from PALs.'
  }
  return null
}

/** The same check for a room: only one-to-one personal chats (not groups or Page inboxes) are restricted. */
export const contactRefusalInRoom = async (db: SupabaseClient, roomId: string, senderId: string, kind: ContactKind): Promise<string | null> => {
  const { data: room } = await db.from('chat_rooms').select('is_group_chat, page_id').eq('id', roomId).maybeSingle()
  if (!room || room.is_group_chat || room.page_id) return null
  const { data: members } = await db.from('chat_room_members').select('user_id').eq('room_id', roomId).neq('user_id', senderId).limit(2)
  if (members?.length !== 1) return null
  return contactRefusal(db, senderId, members[0]!.user_id as string, kind)
}
