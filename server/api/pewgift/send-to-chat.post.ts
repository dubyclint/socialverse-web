import { serverSupabaseClient } from '#supabase/server'
import { requireAuth } from '~/server/gateway/auth/auth-bouncer'
import { mapGiftError } from '~/server/utils/pewgift-errors'
import { enforceRateLimit } from '~/server/utils/rate-limit'
import type { Database } from '~/types/database.types'
import { getSocketServer, chatAudience } from '~/server/utils/socket-hub'
import { assertAllowed } from '~/server/utils/staff'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { contactRefusalInRoom } from '~/server/utils/contact-controls'

interface SendGiftToChatRequest {
  chatId: string
  recipientId: string
  giftTypeId: string
  quantity?: number
  message?: string
  isAnonymous?: boolean
}

export default defineEventHandler(async (event) => {
  const user = await requireAuth(event)
  await assertAllowed(user.id, 'gift')
  await enforceRateLimit(event, 'pewgift:send', { limit: 30, windowMs: 60_000 }, user.id)
  const body = await readBody<SendGiftToChatRequest>(event)

  if (!body.chatId || !body.recipientId || !body.giftTypeId) {
    throw createError({ statusCode: 400, statusMessage: 'Missing required fields' })
  }

  const supabase = await serverSupabaseClient<Database>(event)

  const { data: membership } = await supabase
    .from('chat_room_members')
    .select('room_id')
    .eq('room_id', body.chatId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (!membership) {
    throw createError({ statusCode: 403, statusMessage: 'You are not a member of this chat' })
  }
  if (body.recipientId === user.id) {
    throw createError({ statusCode: 400, statusMessage: 'You cannot gift yourself' })
  }

  const { data: recipientMembership } = await supabase
    .from('chat_room_members')
    .select('room_id')
    .eq('room_id', body.chatId)
    .eq('user_id', body.recipientId)
    .maybeSingle()

  if (!recipientMembership) {
    throw createError({ statusCode: 400, statusMessage: 'The recipient is not in this chat' })
  }

  const { data: gift, error: giftError } = await supabase
    .from('gift_catalog')
    .select('id, name')
    .eq('id', body.giftTypeId)
    .single()

  if (giftError || !gift) throw createError({ statusCode: 404, statusMessage: 'Gift not found' })

  // Refuse before charging: a restricted 1:1 chat would reject the gift message after the transfer.
  const refusal = await contactRefusalInRoom(getServiceClient(), body.chatId, user.id, 'message')
  if (refusal) throw createError({ statusCode: 403, statusMessage: refusal })

  const { data: result, error: txError } = await supabase.rpc('send_pewgift', {
    p_sender_id: user.id,
    p_recipient_id: body.recipientId,
    p_gift_id: body.giftTypeId,
    p_quantity: body.quantity ?? 1,
    p_stream_id: undefined,
    p_context: { chat_room_id: body.chatId, anonymous: body.isAnonymous ?? false }
  })

  if (txError) throw mapGiftError(txError)

  const receipt = result as { transaction_id: string, total_cost: number, new_sender_balance: number }

  // Drives the recipient's money rain and unopened-gift wallet badge.
  await supabase.from('notifications').insert({
    recipient_id: body.recipientId,
    notifier_id: body.isAnonymous ? null : user.id,
    event_type: 'GIFT_RECEIVED',
    source_id: body.chatId,
    message_text: `sent you ${body.quantity && body.quantity > 1 ? `${body.quantity}× ` : 'a '}${gift.name} in chat`,
    is_read: false
  } as never)

  const content = body.message || `Sent a ${gift.name}!`
  const { data: inserted } = await supabase.from('chat_messages').insert({
    room_id: body.chatId,
    sender_id: user.id,
    message_text: content,
    metadata: {
      kind: 'gift',
      gift_id: gift.id,
      gift_name: gift.name,
      quantity: body.quantity ?? 1,
      anonymous: body.isAnonymous ?? false,
      transaction_id: receipt.transaction_id
    }
  }).select('id, created_at').single()

  if (inserted) {
    const [{ data: members }, { data: sender }] = await Promise.all([
      supabase.from('chat_room_members').select('user_id').eq('room_id', body.chatId),
      supabase.from('user').select('username, display_name, avatar_url').eq('user_id', user.id).maybeSingle()
    ])
    getSocketServer()?.to(chatAudience(body.chatId, (members ?? []).map(member => member.user_id))).emit('chat:message', {
      id: inserted.id,
      chatId: body.chatId,
      content,
      attachments: [],
      messageType: 'gift',
      gift: { name: gift.name, quantity: body.quantity ?? 1 },
      senderId: user.id,
      senderName: sender?.display_name || sender?.username || 'unknown',
      senderAvatar: sender?.avatar_url || undefined,
      timestamp: inserted.created_at
    })
  }

  return {
    success: true,
    data: { transactionId: receipt.transaction_id, newBalance: receipt.new_sender_balance }
  }
})
