import { serverSupabaseClient } from '#supabase/server'
import { requireAuth } from '~/server/gateway/auth/auth-bouncer'
import type { Database } from '~/types/database.types'
import type { Chat, ChatMember } from '~/types/chat'
import { pageRoomsById } from '~/server/utils/page-chat'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { privacyGate } from '~/server/utils/privacy-visibility'
import { resolveActor } from '~/server/utils/actor'

export default defineEventHandler(async (event) => {
  const user = await requireAuth(event)
  const client = await serverSupabaseClient<Database>(event)

  const { data: memberships, error: membershipError } = await client
    .from('chat_room_members')
    .select('room_id, is_pinned, muted_until')
    .eq('user_id', user.id)

  if (membershipError) {
    throw createError({ statusCode: 500, statusMessage: membershipError.message })
  }

  const mine = new Map((memberships || []).map(m => [m.room_id, m as { room_id: string, is_pinned?: boolean | null, muted_until?: string | null }]))
  const actor = await resolveActor(event)
  const allRoomIds = (memberships || []).map(m => m.room_id)
  const pageRooms = await pageRoomsById(allRoomIds)
  // A Page's inbox holds only its own conversations; the personal inbox hides the Page side of them.
  const roomIds = allRoomIds.filter((id) => {
    const room = pageRooms.get(id)
    return actor.type === 'PAGE' ? room?.page.id === actor.id : !room || room.visitorId === user.id
  })
  if (roomIds.length === 0) return { success: true, data: [] as Chat[] }

  const [{ data: rooms }, { data: messages }, { data: unread }, { data: memberRows }] = await Promise.all([
    client
      .from('chat_rooms')
      .select('id, room_name, room_avatar, is_group_chat, updated_at, disappearing_seconds')
      .in('id', roomIds)
      .order('updated_at', { ascending: false }),
    client
      .from('chat_messages')
      .select('room_id, message_text, message_type, created_at')
      .in('room_id', roomIds)
      .order('created_at', { ascending: false }),
    client.rpc('chat_unread_counts'),
    client.from('chat_room_members').select('room_id, user_id').in('room_id', roomIds)
  ])

  const membersByRoom = new Map<string, string[]>()
  for (const row of memberRows ?? []) {
    membersByRoom.set(row.room_id, [...(membersByRoom.get(row.room_id) ?? []), row.user_id])
  }

  const peerIds = Array.from(new Set((memberRows ?? []).map(row => row.user_id).filter(id => id !== user.id)))
  const { data: people } = peerIds.length
    ? await client.from('user').select('user_id, username, display_name, avatar_url, is_verified, verified_type').in('user_id', peerIds)
    : { data: [] }
  const canSee = await privacyGate(getServiceClient(), user.id, peerIds)
  const personById = new Map((people ?? []).map(person => [person.user_id, {
    ...person,
    avatar_url: canSee(person.user_id, 'profilePhoto') ? person.avatar_url : null
  }]))

  const unreadByRoom = new Map((unread ?? []).map(row => [row.room_id, Number(row.unread)]))

  const latestByRoom = new Map<string, { message_text: string | null, message_type: string | null, created_at: string }>()
  for (const message of messages || []) {
    if (!latestByRoom.has(message.room_id)) latestByRoom.set(message.room_id, message)
  }

  const data: Chat[] = (rooms || []).map(room => {
    const latest = latestByRoom.get(room.id)
    const members = membersByRoom.get(room.id) ?? []
    const isGroup = room.is_group_chat ?? false
    // A direct chat is shown as the other person, never as the stored room name.
    const pageRoom = pageRooms.get(room.id)
    const isVisitor = pageRoom ? pageRoom.visitorId === user.id : false
    // In a Page conversation the visitor sees the Page; the Page's admins see the visitor.
    const peer = isGroup || isVisitor
      ? undefined
      : personById.get(pageRoom ? pageRoom.visitorId ?? '' : members.find(id => id !== user.id) ?? '')
    const personName = peer?.display_name || peer?.username || 'Direct message'
    const name = isGroup
      ? room.room_name || 'Group'
      : pageRoom
        ? isVisitor ? pageRoom.page.name : `${personName} · ${pageRoom.page.name}`
        : personName
    const preview = latest
      ? latest.message_text || (latest.message_type === 'audio' ? 'Voice message' : 'Attachment')
      : undefined

    return {
      id: room.id,
      name,
      title: name,
      avatar: (isGroup ? room.room_avatar : isVisitor ? pageRoom?.page.avatar_url : peer?.avatar_url) || undefined,
      pageId: pageRoom?.page.id,
      isVerified: isGroup ? false : isVisitor ? pageRoom?.page.is_verified === true : peer?.is_verified === true,
      verifiedType: isVisitor ? pageRoom?.page.verified_type ?? null : peer?.verified_type ?? null,
      pageHandle: pageRoom?.page.handle,
      type: isGroup ? 'group' as const : 'direct' as const,
      userId: peer?.user_id,
      username: peer?.username,
      participantCount: members.length,
      members: isGroup
        ? members.filter(id => id !== user.id).map((id): ChatMember => {
            const person = personById.get(id)
            return {
              userId: id,
              name: person?.display_name || person?.username || 'Member',
              avatar: person?.avatar_url || undefined
            }
          })
        : undefined,
      lastMessage: preview,
      lastMessageTime: latest ? new Date(latest.created_at).getTime() : undefined,
      unreadCount: unreadByRoom.get(room.id) ?? 0,
      isPinned: mine.get(room.id)?.is_pinned === true,
      disappearingSeconds: room.disappearing_seconds ?? 0,
      isMuted: Boolean(mine.get(room.id)?.muted_until && new Date(mine.get(room.id)!.muted_until!).getTime() > Date.now()),
      isGroup
    }
  })
  // Pinned chats (max 5) stay on top.
  data.sort((a, b) => Number(b.isPinned) - Number(a.isPinned))

  return { success: true, data }
})
