import type { Server as SocketIOServer, Socket } from 'socket.io'
import type { SupabaseClient } from '@supabase/supabase-js'
import { sendPushAlert } from '../../utils/send-push-alert'
import { contactRefusal, contactRefusalInRoom } from '../../utils/contact-controls'
import { livekitAvailable, livekitToken, livekitUrl, reportLivekitFailure } from '../../utils/livekit'

/** Everyone on a call, caller included. */
export const MAX_CALL_PARTICIPANTS = 8
const RING_TIMEOUT_MS = 45_000
const DISCONNECT_GRACE_MS = 60_000

interface LiveCall {
  id: string
  chatId: string
  hostId: string
  mode: 'AUDIO' | 'VIDEO'
  joined: Set<string>
  invited: Map<string, ReturnType<typeof setTimeout>>
  connected: boolean
  connectedAt?: number
  /** Everyone on a call uses the same engine: LiveKit (SFU) or the mesh WebRTC fallback. */
  provider: 'livekit' | 'webrtc'
  /** LiveKit media key, Megolm-encrypted by the host for the participants' devices. The server never sees the key. */
  keyBox?: { id: string, sender: string, ciphertext: string, ts: number }
  /** The call:incoming payload, replayed to an invitee whose app opens while it is still ringing. */
  /** What each pending invitee was rung with, so a replay never turns a voice invite into video. */
  ringPayloads?: Map<string, Record<string, unknown>>
}

interface Person {
  userId: string
  name: string
  avatar?: string
}

interface CallContext {
  io: SocketIOServer
  admin: SupabaseClient
  socket: Socket & { userId?: string }
  isMember: (chatId: string, userId: string) => Promise<boolean>
}

// Who is currently in or being rung for each call. The call_sessions row is the
// durable record; this is the live signalling state for the running server.
const liveCalls = new Map<string, LiveCall>()

const userRoom = (userId: string) => `user:${userId}`

const occupancy = (call: LiveCall) => call.joined.size + call.invited.size

const lookupPeople = async (admin: SupabaseClient, ids: string[]): Promise<Person[]> => {
  if (!ids.length) return []
  const { data } = await admin
    .from('user')
    .select('user_id, username, display_name, avatar_url')
    .in('user_id', ids)
  const rows = (data ?? []) as { user_id: string, username: string | null, display_name: string | null, avatar_url: string | null }[]
  const byId = new Map(rows.map(row => [row.user_id, row]))
  return ids.map(id => {
    const row = byId.get(id)
    return { userId: id, name: row?.display_name || row?.username || 'Someone', avatar: row?.avatar_url || undefined }
  })
}

const isOnline = async (io: SocketIOServer, userId: string) =>
  (await io.in(userRoom(userId)).fetchSockets()).length > 0

const sharesChat = async (admin: SupabaseClient, a: string, b: string) => {
  const { data } = await admin.from('chat_room_members').select('room_id').eq('user_id', a)
  const rooms = (data ?? []).map((row: { room_id: string }) => row.room_id)
  if (!rooms.length) return false
  const { data: shared } = await admin
    .from('chat_room_members')
    .select('room_id')
    .eq('user_id', b)
    .in('room_id', rooms)
    .limit(1)
  return Boolean(shared?.length)
}

const mmss = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`

/** Every call leaves a line in the chat (missed, or answered with its length), like WhatsApp. */
const logCallMessage = async (ctx: Pick<CallContext, 'io' | 'admin'>, call: LiveCall) => {
  const duration = call.connectedAt ? Math.max(0, Math.round((Date.now() - call.connectedAt) / 1000)) : 0
  const kind = call.mode === 'VIDEO' ? 'video' : 'voice'
  const status = call.connected ? 'ANSWERED' : 'MISSED'
  const text = call.connected ? `${kind === 'video' ? 'Video' : 'Voice'} call · ${mmss(duration)}` : `Missed ${kind} call`
  const meta = { id: call.id, mode: call.mode, status, duration }
  const { data: row } = await ctx.admin
    .from('chat_messages')
    .insert({ room_id: call.chatId, sender_id: call.hostId, message_text: text, message_type: 'call', metadata: { call: meta } })
    .select('id, created_at')
    .single()
  if (!row) return
  await ctx.admin.from('chat_rooms').update({ updated_at: new Date().toISOString() }).eq('id', call.chatId)
  const { data: members } = await ctx.admin.from('chat_room_members').select('user_id').eq('room_id', call.chatId)
  const [host] = await lookupPeople(ctx.admin, [call.hostId])
  const rooms = [`chat:${call.chatId}`, ...((members ?? []) as { user_id: string }[]).map(m => userRoom(m.user_id))]
  ctx.io.to(rooms).emit('chat:message', {
    id: (row as { id: string }).id,
    chatId: call.chatId,
    content: text,
    attachments: [],
    messageType: 'call',
    replyToId: null,
    forwarded: false,
    expiresAt: null,
    senderId: call.hostId,
    senderName: host?.name,
    senderAvatar: host?.avatar,
    timestamp: (row as { created_at: string }).created_at,
    call: meta
  })
}

/** Stops the full-screen ringing on phones that were rung while the app was closed. */
const cancelRingPush = (userIds: string[], callId: string) => {
  for (const userId of userIds) {
    void sendPushAlert(userId, '', '', { data: { type: 'call_cancel', callId }, dataOnly: true, ttl: 60 })
  }
}

const finish = async (ctx: Pick<CallContext, 'io' | 'admin'>, call: LiveCall) => {
  if (!liveCalls.has(call.id)) return
  liveCalls.delete(call.id)
  for (const timer of call.invited.values()) clearTimeout(timer)
  const stillRinging = [...call.invited.keys()]
  const everyone = [...call.joined, ...stillRinging]
  cancelRingPush(stillRinging, call.id)
  call.invited.clear()
  call.joined.clear()
  await ctx.admin
    .from('call_sessions')
    .update({ status: call.connected ? 'DISCONNECTED' : 'MISSED', ended_at: new Date().toISOString() })
    .eq('id', call.id)
  for (const userId of everyone) ctx.io.to(userRoom(userId)).emit('call:ended', { callId: call.id })
  await logCallMessage(ctx, call).catch(err => console.warn('[calls] call log failed', err))
}

/** A call ends once nobody is left to talk to and nobody is still being rung. */
const settle = async (ctx: Pick<CallContext, 'io' | 'admin'>, call: LiveCall) => {
  if (call.joined.size === 0 || (call.joined.size === 1 && call.invited.size === 0)) {
    await finish(ctx, call)
  }
}

const removeParticipant = async (
  ctx: Pick<CallContext, 'io' | 'admin'>,
  call: LiveCall,
  userId: string,
  reason: 'left' | 'declined' | 'missed'
) => {
  const timer = call.invited.get(userId)
  if (timer) clearTimeout(timer)
  const wasInvited = call.invited.delete(userId)
  const wasJoined = call.joined.delete(userId)
  if (!wasInvited && !wasJoined) return
  if (wasInvited) cancelRingPush([userId], call.id)

  ctx.io.to(userRoom(userId)).emit('call:ended', { callId: call.id })
  if (reason === 'missed' && wasInvited) {
    const [host] = await lookupPeople(ctx.admin, [call.hostId])
    await ctx.admin.from('notifications').insert({
      recipient_id: userId,
      notifier_id: call.hostId,
      event_type: 'MISSED_CALL',
      source_id: call.chatId,
      message_text: `Missed ${call.mode === 'VIDEO' ? 'video' : 'voice'} call from ${host?.name ?? 'someone'}`
    })
  }
  for (const other of call.joined) {
    ctx.io.to(userRoom(other)).emit('call:participant-left', { callId: call.id, userId, reason })
  }
  await settle(ctx, call)
}

const ring = async (ctx: CallContext, call: LiveCall, targets: string[], inviterId: string) => {
  const [inviter] = await lookupPeople(ctx.admin, [inviterId])
  const participants = await lookupPeople(ctx.admin, [...call.joined])
  const payload = {
    id: call.id,
    room_id: call.chatId,
    host_id: inviterId,
    call_mode: call.mode,
    provider: call.provider,
    callerName: inviter?.name,
    callerAvatar: inviter?.avatar,
    participants
  }
  call.ringPayloads ??= new Map()
  const kind = call.mode === 'VIDEO' ? 'video' : 'voice'
  const caller = inviter?.name ?? 'Someone'
  // Each callee's chosen ringtone, so a closed Android app rings with it too.
  const { data: toneRows } = await ctx.admin.from('user_settings').select('user_id, notifications').in('user_id', targets)
  const tones = new Map(((toneRows ?? []) as { user_id: string, notifications: { callTone?: string } | null }[])
    .map(row => [row.user_id, String(row.notifications?.callTone || 'system')]))
  for (const target of targets) {
    call.invited.set(target, setTimeout(() => {
      void removeParticipant(ctx, call, target, 'missed')
      void sendPushAlert(target, 'Missed call', `Missed ${kind} call from ${caller}`, { data: { type: 'missed_call', chatId: call.chatId }, channel: 'default' })
    }, RING_TIMEOUT_MS))
    call.ringPayloads.set(target, payload)
    ctx.io.to(userRoom(target)).emit('call:incoming', payload)
    // Rings the phone even when Viorp is closed; opening the app replays call:incoming.
    void sendPushAlert(target, caller, `Incoming ${kind} call`, {
      data: { type: 'call', callId: call.id, chatId: call.chatId, mode: call.mode, callerName: caller, ringtone: tones.get(target) ?? 'system' },
      channel: 'calls',
      dataOnly: true,
      ttl: Math.round(RING_TIMEOUT_MS / 1000)
    })
  }
}

/**
 * Mesh audio/video calls for up to MAX_CALL_PARTICIPANTS people. SDP/ICE are
 * relayed only between people who are both on the call; whoever joins sends
 * offers to everyone already there.
 */
export const registerCallHandlers = (ctx: CallContext) => {
  const { io, admin, socket, isMember } = ctx

  const replayRinging = () => {
    if (!socket.userId) return
    for (const call of liveCalls.values()) {
      const payload = call.ringPayloads?.get(socket.userId)
      if (call.invited.has(socket.userId) && payload) socket.emit('call:incoming', payload)
    }
  }
  replayRinging()
  // Sent once the call UI is listening, in case the connect-time replay arrived before it mounted.
  socket.on('call:sync', replayRinging)

  socket.on('call:invite', async (data: { chatId?: string, callType?: string, targetUserIds?: string[], targetUserId?: string }, ack?: (result: unknown) => void) => {
    const userId = socket.userId
    const chatId = data?.chatId
    if (!userId || !chatId) return ack?.({ success: false, error: 'Invalid call request' })
    if (!(await isMember(chatId, userId))) return ack?.({ success: false, error: 'Not a member of this chat' })
    const refusal = await contactRefusalInRoom(admin, chatId, userId, data.callType === 'video' ? 'video' : 'voice')
    if (refusal) return ack?.({ success: false, error: refusal })

    const { data: memberRows } = await admin.from('chat_room_members').select('user_id').eq('room_id', chatId)
    const members = ((memberRows ?? []) as { user_id: string }[]).map(row => row.user_id).filter(id => id !== userId)
    const requested = data.targetUserIds?.length ? data.targetUserIds : data.targetUserId ? [data.targetUserId] : null
    let targets = requested ? members.filter(id => requested.includes(id)) : members
    if (!targets.length) return ack?.({ success: false, error: 'Nobody to call in this chat' })

    if (targets.length > MAX_CALL_PARTICIPANTS - 1) {
      if (requested) {
        return ack?.({ success: false, error: `A call can have at most ${MAX_CALL_PARTICIPANTS} people` })
      }
      // Large groups ring the members who are online first, up to the cap.
      const online = await Promise.all(targets.map(id => isOnline(io, id)))
      targets = [...targets.filter((_, i) => online[i]), ...targets.filter((_, i) => !online[i])]
        .slice(0, MAX_CALL_PARTICIPANTS - 1)
    }

    const mode = data.callType === 'video' ? 'VIDEO' : 'AUDIO'
    const { data: row, error } = await admin
      .from('call_sessions')
      .insert({ room_id: chatId, host_id: userId, recipient_id: targets[0], call_mode: mode, status: 'RINGING' })
      .select('id')
      .single()
    if (error || !row) return ack?.({ success: false, error: 'Failed to start call' })

    const call: LiveCall = {
      id: (row as { id: string }).id,
      chatId,
      hostId: userId,
      mode,
      joined: new Set([userId]),
      invited: new Map(),
      connected: false,
      provider: livekitAvailable() ? 'livekit' : 'webrtc'
    }
    liveCalls.set(call.id, call)
    await ring(ctx, call, targets, userId)

    ack?.({ success: true, call: { id: call.id, provider: call.provider }, invited: await lookupPeople(admin, targets) })
  })

  socket.on('call:add', async (data: { callId?: string, userIds?: string[] }, ack?: (result: unknown) => void) => {
    const userId = socket.userId
    const call = data?.callId ? liveCalls.get(data.callId) : undefined
    if (!userId || !call || !call.joined.has(userId)) return ack?.({ success: false, error: 'Not on this call' })

    const candidates = [...new Set(data.userIds ?? [])].filter(id => id !== userId && !call.joined.has(id) && !call.invited.has(id))
    if (occupancy(call) + candidates.length > MAX_CALL_PARTICIPANTS) {
      return ack?.({ success: false, error: `A call can have at most ${MAX_CALL_PARTICIPANTS} people` })
    }

    const allowed: string[] = []
    for (const id of candidates) {
      const kind = call.mode === 'VIDEO' ? 'video' : 'voice'
      // Members of this call's room follow the same rule as the first ring (groups open, 1:1 checked); others are direct contacts.
      if (await isMember(call.chatId, id)) {
        // Groups and Page inboxes stay open; in a 1:1 room the adder (possibly a guest) needs direct contact permission.
        const { data: room } = await admin.from('chat_rooms').select('is_group_chat, page_id').eq('id', call.chatId).maybeSingle()
        if (!(room?.is_group_chat || room?.page_id) && (await contactRefusal(admin, userId, id, kind))) continue
      } else if (!(await sharesChat(admin, userId, id)) || (await contactRefusal(admin, userId, id, kind))) continue
      allowed.push(id)
    }
    if (!allowed.length) return ack?.({ success: false, error: 'Nobody to add' })

    await ring(ctx, call, allowed, userId)
    const added = await lookupPeople(admin, allowed)
    for (const other of call.joined) {
      if (other !== userId) io.to(userRoom(other)).emit('call:participants-invited', { callId: call.id, people: added })
    }
    ack?.({ success: true, invited: added })
  })

  socket.on('call:accept', async (data: { callId?: string }) => {
    const userId = socket.userId
    const call = data?.callId ? liveCalls.get(data.callId) : undefined
    if (!userId || !call || !call.invited.has(userId)) {
      if (userId && data?.callId) socket.emit('call:ended', { callId: data.callId })
      return
    }

    clearTimeout(call.invited.get(userId))
    call.invited.delete(userId)
    const existing = [...call.joined]
    call.joined.add(userId)

    if (!call.connected) {
      call.connected = true
      call.connectedAt = Date.now()
      await admin
        .from('call_sessions')
        .update({ status: 'CONNECTED', started_at: new Date().toISOString() })
        .eq('id', call.id)
    }

    const [joiner] = await lookupPeople(admin, [userId])
    for (const other of existing) {
      io.to(userRoom(other)).emit('call:participant-joined', { callId: call.id, person: joiner })
    }
    socket.emit('call:accepted', { callId: call.id, provider: call.provider, participants: await lookupPeople(admin, existing) })
    // The same account may be ringing on another device.
    socket.to(userRoom(userId)).emit('call:ended', { callId: call.id })
  })

  // Room token for someone who has joined (answered) a LiveKit call. The room name is the call id.
  socket.on('call:livekit-token', async (data: { callId?: string, e2ee?: boolean }, ack?: (result: unknown) => void) => {
    const userId = socket.userId
    const call = data?.callId ? liveCalls.get(data.callId) : undefined
    if (!userId || !call || !call.joined.has(userId)) return ack?.({ success: false, error: 'Not on this call' })
    if (call.provider !== 'livekit' || !livekitAvailable()) return ack?.({ success: false, provider: call.provider, error: 'LiveKit unavailable' })
    // An app without media encryption couldn't play encrypted tracks: refusing it moves the call to WebRTC.
    if (data.e2ee !== true) return ack?.({ success: false, provider: call.provider, error: 'Update the app for encrypted calls' })
    try {
      const [me] = await lookupPeople(admin, [userId])
      ack?.({
        success: true, url: livekitUrl(), token: await livekitToken(call.id, userId, me?.name),
        you: userId, host: call.hostId, members: [...new Set([...call.joined, ...call.invited.keys()])], keyBox: call.keyBox ?? null
      })
    } catch (err) {
      reportLivekitFailure(String((err as Error)?.message ?? err))
      ack?.({ success: false, error: 'LiveKit unavailable' })
    }
  })

  // The host shares the end-to-end media key (opaque ciphertext) with everyone on the call.
  socket.on('call:e2ee-key', (data: { callId?: string, id?: string, ciphertext?: string }) => {
    const userId = socket.userId
    const call = data?.callId ? liveCalls.get(data.callId) : undefined
    if (!userId || !call || call.hostId !== userId || !call.joined.has(userId) || call.provider !== 'livekit') return
    if (typeof data.ciphertext !== 'string' || data.ciphertext.length > 64_000 || !/^[\w-]{8,64}$/.test(String(data.id))) return
    call.keyBox = { id: String(data.id), sender: userId, ciphertext: data.ciphertext, ts: Date.now() }
    for (const other of new Set([...call.joined, ...call.invited.keys()])) {
      if (other !== userId) io.to(userRoom(other)).emit('call:e2ee-key', { callId: call.id, ...call.keyBox })
    }
  })

  // A client could not reach LiveKit (timeout, quota, network) or cannot encrypt end to end: the whole call moves to mesh WebRTC.
  socket.on('call:fallback', (data: { callId?: string, reason?: string, kind?: string }) => {
    const userId = socket.userId
    const call = data?.callId ? liveCalls.get(data.callId) : undefined
    if (!userId || !call || !call.joined.has(userId) || call.provider !== 'livekit') return
    // The client's reason is untrusted: count it as one connection failure, never as a quota rejection.
    console.warn('[livekit] client fallback:', String(data.reason ?? '').slice(0, 200))
    // Missing end-to-end encryption on a device is not a LiveKit outage.
    // Token refusals were already judged here when issued; only real connection failures count.
    if (data.kind !== 'e2ee' && !String(data.reason ?? '').startsWith('token')) reportLivekitFailure('client connection failure')
    call.provider = 'webrtc'
    for (const target of call.invited.keys()) {
      const ringPayload = call.ringPayloads?.get(target)
      if (ringPayload) ringPayload.provider = 'webrtc'
    }
    // Mesh needs one offer per pair: the lower user id offers, so no two offers cross.
    const joined = [...call.joined]
    for (const other of [...call.joined, ...call.invited.keys()]) {
      const offerTo = call.joined.has(other) ? joined.filter(id => id > other) : []
      io.to(userRoom(other)).emit('call:provider', { callId: call.id, provider: 'webrtc', offerTo })
    }
  })

  socket.on('call:reject', async (data: { callId?: string }) => {
    const call = data?.callId ? liveCalls.get(data.callId) : undefined
    if (socket.userId && call) await removeParticipant(ctx, call, socket.userId, 'declined')
  })

  socket.on('call:end', async (data: { callId?: string }) => {
    const call = data?.callId ? liveCalls.get(data.callId) : undefined
    if (socket.userId && call) await removeParticipant(ctx, call, socket.userId, 'left')
  })

  socket.on('call:signal', (data: { callId?: string, targetUserId?: string, payloadType?: string, payload?: unknown }) => {
    const userId = socket.userId
    const call = data?.callId ? liveCalls.get(data.callId) : undefined
    if (!userId || !call || !data.payload || !call.joined.has(userId)) return

    const target = data.targetUserId ?? (call.joined.size === 2 ? [...call.joined].find(id => id !== userId) : undefined)
    if (!target || !call.joined.has(target)) return
    // A voice call switched to video: people added later are invited (and offer) as video too.
    if (data.payloadType === 'video-upgrade') call.mode = 'VIDEO'

    io.to(userRoom(target)).emit('call:signal', {
      callId: call.id,
      senderId: userId,
      payloadType: data.payloadType,
      payload: data.payload
    })
  })

  // Mobile sockets drop and reconnect on network blips while WebRTC media keeps
  // flowing, so only treat someone as gone if they stay offline for a while.
  socket.on('disconnect', () => {
    const userId = socket.userId
    if (!userId) return
    setTimeout(async () => {
      if (await isOnline(io, userId)) return
      for (const call of [...liveCalls.values()]) {
        if (call.joined.has(userId)) await removeParticipant(ctx, call, userId, 'left')
      }
    }, DISCONNECT_GRACE_MS)
  })
}
