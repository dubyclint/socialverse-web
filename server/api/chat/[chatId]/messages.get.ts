import { serverSupabaseClient } from '#supabase/server'
import { requireAuth } from '~/server/gateway/auth/auth-bouncer'
import type { Database } from '~/types/database.types'
import type { ChatMessage } from '~/types/chat'
import { pageRoomsById, pageSenderOverride } from '~/server/utils/page-chat'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { loadPrivacy } from '~/server/utils/privacy-visibility'

const PAGE_SIZE = 50

export default defineEventHandler(async (event) => {
  const user = await requireAuth(event)
  const chatId = getRouterParam(event, 'chatId')
  if (!chatId) throw createError({ statusCode: 400, statusMessage: 'Missing chat id' })

  const client = await serverSupabaseClient<Database>(event)

  const { data: members } = await client
    .from('chat_room_members')
    .select('user_id, last_delivered_at, last_read_at')
    .eq('room_id', chatId)

  const membership = (members || []).find(member => member.user_id === user.id)
  if (!membership) throw createError({ statusCode: 403, statusMessage: 'Not a member of this chat' })

  // A message counts as delivered/read once every other member's watermark
  // has passed it.
  const others = (members || []).filter(member => member.user_id !== user.id)
  const watermark = (column: 'last_delivered_at' | 'last_read_at'): number => {
    if (!others.length) return 0
    let earliest = Infinity
    for (const member of others) {
      const value = column === 'last_delivered_at' ? member.last_delivered_at : member.last_read_at
      if (!value) return 0
      earliest = Math.min(earliest, new Date(value).getTime())
    }
    return earliest
  }

  const deliveredUpTo = watermark('last_delivered_at')
  // Read ticks are mutual: hidden if the viewer or any other member turned read receipts off.
  const prefs = await loadPrivacy(getServiceClient(), (members || []).map(member => member.user_id))
  const receiptsOn = [...prefs.values()].every(p => p.readReceipts !== false)
  const readUpTo = receiptsOn ? watermark('last_read_at') : 0

  const { data: rows, error } = await client
    .from('chat_messages')
    .select(
      'id, sender_id, message_text, created_at, room_id, attachment_urls, message_type, reply_to_id, edited_at, deleted_at, deleted_for_everyone, expires_at, metadata, is_view_once, viewed_at, view_once_burned_at'
    )
    .eq('room_id', chatId)
    .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
    .order('created_at', { ascending: false })
    .limit(PAGE_SIZE)

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  // Messages a member cleared for themselves disappear; deletions for everyone stay as tombstones.
  const hiddenForMe = (meta: unknown) => {
    const list = (meta as { hidden_for?: unknown } | null)?.hidden_for
    return Array.isArray(list) && list.includes(user.id)
  }
  const visible = (rows || []).filter(row => (!row.deleted_at || row.deleted_for_everyone) && !hiddenForMe(row.metadata))

  const senderIds = Array.from(new Set(visible.map(row => row.sender_id)))
  const { data: senders } = senderIds.length
    ? await client.from('user').select('user_id, username, display_name, avatar_url, is_verified, verified_type').in('user_id', senderIds)
    : { data: [] }

  const senderById = new Map((senders || []).map(sender => [sender.user_id, sender]))
  const pageRoom = (await pageRoomsById([chatId])).get(chatId)

  const messageIds = visible.map(row => row.id)
  const { data: reactionRows } = messageIds.length
    ? await client
      .from('chat_message_reactions')
      .select('message_id, user_id, emoji_code')
      .in('message_id', messageIds)
    : { data: [] }

  const reactionsByMessage = new Map<string, { emoji: string; count: number; reacted: boolean }[]>()
  for (const reaction of reactionRows || []) {
    const list = reactionsByMessage.get(reaction.message_id) ?? []
    const entry = list.find(item => item.emoji === reaction.emoji_code)
    if (entry) {
      entry.count += 1
      entry.reacted = entry.reacted || reaction.user_id === user.id
    } else {
      list.push({ emoji: reaction.emoji_code, count: 1, reacted: reaction.user_id === user.id })
    }
    reactionsByMessage.set(reaction.message_id, list)
  }

  // Quoted messages may be older than this page, so they are fetched by id.
  const replyIds = Array.from(
    new Set(visible.map(row => row.reply_to_id).filter((id): id is string => Boolean(id)))
  )
  const { data: replyRows } = replyIds.length
    ? await client
      .from('chat_messages')
      .select('id, sender_id, message_text, deleted_at, metadata, expires_at')
      .in('id', replyIds)
    : { data: [] }

  const replyById = new Map((replyRows || []).map(row => [row.id, row]))

  // View Once: never expose the private file; only who has opened it.
  const viewOnceIds = visible.filter(row => row.is_view_once).map(row => row.id)
  const { data: viewRows } = viewOnceIds.length
    ? await getServiceClient().from('chat_message_views').select('message_id, user_id').in('message_id', viewOnceIds)
    : { data: [] }
  const viewersOf = new Map<string, string[]>()
  for (const v of viewRows ?? []) viewersOf.set(v.message_id, [...(viewersOf.get(v.message_id) ?? []), v.user_id])
  const viewOnceOf = (row: { id: string, is_view_once?: boolean | null, metadata: unknown, view_once_burned_at?: string | null }): ChatMessage['viewOnce'] => {
    if (!row.is_view_once) return undefined
    const kind = (row.metadata as { view_once?: { kind?: string } } | null)?.view_once?.kind === 'video' ? 'video' : 'image'
    const viewers = viewersOf.get(row.id) ?? []
    return { kind, openedByMe: viewers.includes(user.id), openedCount: viewers.length, burned: Boolean(row.view_once_burned_at) }
  }

  const giftOf = (metadata: unknown): ChatMessage['gift'] => {
    const meta = metadata as { kind?: string, gift_name?: string, quantity?: number } | null
    return meta?.kind === 'gift' ? { name: meta.gift_name || 'Gift', quantity: Number(meta.quantity) || 1 } : undefined
  }

  const data: ChatMessage[] = visible.reverse().map((row) => {
    const sender = senderById.get(row.sender_id)
    const timestamp = new Date(row.created_at).getTime()
    const own = row.sender_id === user.id
    const quotedRow = row.reply_to_id ? replyById.get(row.reply_to_id) : undefined
    // An expired (disappeared) original shows as deleted in quotes too.
    const quoted = quotedRow && quotedRow.expires_at && new Date(quotedRow.expires_at).getTime() <= Date.now()
      ? { ...quotedRow, deleted_at: quotedRow.expires_at }
      : quotedRow

    return {
      id: row.id,
      chatId: row.room_id,
      senderId: row.sender_id,
      senderName: sender?.display_name || sender?.username || 'unknown',
      senderAvatar: sender?.avatar_url || undefined,
      senderVerified: sender?.is_verified === true,
      senderVerifiedType: sender?.verified_type ?? null,
      ...pageSenderOverride(pageRoom, row.sender_id),
      content: row.deleted_at ? '' : row.message_text || '',
      e2ee: !row.deleted_at && (row.metadata as { e2ee?: unknown } | null)?.e2ee ? JSON.stringify((row.metadata as { e2ee: unknown }).e2ee) : undefined,
      attachments: row.deleted_at || row.is_view_once ? [] : row.attachment_urls ?? [],
      viewOnce: row.deleted_at ? undefined : viewOnceOf(row),
      messageType: (giftOf(row.metadata) ? 'gift' : row.message_type || 'text') as ChatMessage['messageType'],
      gift: row.deleted_at ? undefined : giftOf(row.metadata),
      forwarded: Boolean((row.metadata as { forwarded?: boolean } | null)?.forwarded),
      replyTo: quoted
        ? {
            id: quoted.id,
            senderId: quoted.sender_id,
            content: quoted.deleted_at ? '' : quoted.message_text || '',
            e2ee: !quoted.deleted_at && (quoted.metadata as { e2ee?: unknown } | null)?.e2ee ? JSON.stringify((quoted.metadata as { e2ee: unknown }).e2ee) : undefined,
            senderName: pageSenderOverride(pageRoom, quoted.sender_id)?.senderName || senderById.get(quoted.sender_id)?.display_name || senderById.get(quoted.sender_id)?.username || undefined,
            deleted: Boolean(quoted.deleted_at)
          }
        : undefined,
      reactions: reactionsByMessage.get(row.id) ?? [],
      editedAt: row.edited_at ?? undefined,
      deleted: Boolean(row.deleted_at),
      expiresAt: row.expires_at ?? undefined,
      timestamp,
      status: !own
        ? undefined
        : timestamp <= readUpTo
          ? ('read' as const)
          : timestamp <= deliveredUpTo
            ? ('delivered' as const)
            : ('sent' as const)
    }
  })

  return { success: true, data }
})
