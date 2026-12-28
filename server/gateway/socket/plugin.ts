import { isAllowedOrigin } from '~/server/utils/cors-origins'
// FILE: /server/gateway/socket/plugin.ts
// ============================================================================
// SOCKET.IO SERVER PLUGIN - FIXED: Single Initialization & Nitro Integration
// ============================================================================

import { Server as SocketIOServer } from 'socket.io'
import type { Socket } from 'socket.io'
import { createClient } from '@supabase/supabase-js'
import { Server as Engine } from 'engine.io'
import type { IncomingMessage, Server as HttpServer } from 'node:http'
import type { Socket as NetSocket } from 'node:net'
import type { Duplex } from 'node:stream'
import { defineEventHandler } from 'h3'
import { setSocketServer, chatAudience } from '~/server/utils/socket-hub'
import { registerCallHandlers } from './calls'
import { assertAllowed } from '~/server/utils/staff'
import { pageRoomsById, pageSenderOverride } from '~/server/utils/page-chat'
import { readReceiptsOn } from '~/server/utils/privacy-visibility'
import { contactRefusalInRoom } from '~/server/utils/contact-controls'

const EDIT_WINDOW_MS = 10 * 60 * 1000

type UpgradeListener = (req: IncomingMessage, socket: Duplex, head: Buffer) => void

interface AuthenticatedSocket extends Socket {
  userId?: string
  email?: string
  authenticated?: boolean
}

let io: SocketIOServer | null = null

export default defineNitroPlugin((nitroApp: any) => {
  console.log('[Socket.IO Plugin] 🚀 Initializing Socket.IO server...')

  if (process.env.NITRO_PRERENDER === 'true') {
    console.log('[Socket.IO Plugin] ⏭️ Skipping during prerender')
    return
  }

  if (io) {
    return
  }

  try {
    // Initialize Engine.io and Socket.IO cleanly once via Nitro
    const engine = new Engine()
    io = new SocketIOServer({
      cors: {
        origin: (origin, cb) => cb(null, !origin || isAllowedOrigin(origin)),
        methods: ['GET', 'POST'],
        credentials: true
      },
      transports: ['websocket', 'polling'],
      pingInterval: 25000,
      pingTimeout: 60000
    })

    io.bind(engine)
    setSocketServer(io)

    // Engine.io performs its own websocket handshake on the raw HTTP server.
    // Nitro's crossws listener stays in charge of every other upgrade path.
    const attachedServers = new WeakSet<HttpServer>()
    const attachUpgrade = (server: HttpServer | undefined) => {
      if (!server || attachedServers.has(server)) return
      attachedServers.add(server)
      const others = server.listeners('upgrade') as UpgradeListener[]
      server.removeAllListeners('upgrade')
      server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
        if (req.url?.startsWith('/socket.io/')) {
          engine.handleUpgrade(req, socket, head)
          return
        }
        for (const listener of others) listener.call(server, req, socket, head)
      })
    }

    const serverOf = (req: IncomingMessage) => (req.socket as NetSocket & { server?: HttpServer }).server
    nitroApp.hooks.hook('request', (event: { node: { req: IncomingMessage } }) => {
      attachUpgrade(serverOf(event.node.req))
    })

    nitroApp.router.use('/socket.io/', defineEventHandler((event) => {
      attachUpgrade(serverOf(event.node.req))
      engine.handleRequest(event.node.req, event.node.res)
      event._handled = true
    }))

    // ============================================================================
    // AUTHENTICATION MIDDLEWARE
    // ============================================================================
    // The handshake token is a Supabase access token; Supabase itself is the
    // only authority that can validate it (the project signs with rotating keys).
    const config = useRuntimeConfig()
    const supabaseUrl = config.public.supabase?.url || process.env.SUPABASE_URL || process.env.NUXT_PUBLIC_SUPABASE_URL || ''
    const supabase = createClient(supabaseUrl, config.public.supabase?.key || process.env.SUPABASE_ANON_KEY || process.env.NUXT_PUBLIC_SUPABASE_ANON_KEY || '')

    // Socket handlers run outside the request cookie context, so membership is
    // checked explicitly against the service-role client rather than via RLS.
    // This plugin can run before server/plugins/00-runtime-env.ts aliases the key, so read both names.
    const admin = createClient(
      supabaseUrl,
      process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || config.supabase?.serviceKey || '',
      { auth: { persistSession: false } }
    )

    const roomOf = (chatId: string) => `chat:${chatId}`

    /** Sender identity is resolved server-side so clients cannot spoof it. */
    const senderOf = async (userId: string) => {
      const { data } = await admin
        .from('user')
        .select('username, display_name, avatar_url, is_verified, verified_type')
        .eq('user_id', userId)
        .maybeSingle()
      return {
        senderName: data?.display_name || data?.username || 'unknown',
        senderAvatar: data?.avatar_url || undefined,
        senderVerified: data?.is_verified === true,
        senderVerifiedType: data?.verified_type ?? null
      }
    }

    /**
     * Delivery/read state is tracked as a per-member watermark, so marking
     * one message read implicitly covers everything older.
     */
    const markWatermark = async (
      chatId: string,
      userId: string,
      column: 'last_delivered_at' | 'last_read_at',
      at: string
    ) => {
      await admin
        .from('chat_room_members')
        .update({ [column]: at })
        .eq('room_id', chatId)
        .eq('user_id', userId)
    }

    const memberRooms = async (chatId: string): Promise<string[]> => {
      const { data } = await admin.from('chat_room_members').select('user_id').eq('room_id', chatId)
      return chatAudience(chatId, (data ?? []).map(member => member.user_id))
    }

    const isMember = async (chatId: string, userId: string): Promise<boolean> => {
      const { data } = await admin
        .from('chat_room_members')
        .select('room_id')
        .eq('room_id', chatId)
        .eq('user_id', userId)
        .maybeSingle()
      return Boolean(data)
    }

    // Users who turned off online presence are never broadcast as online/offline.
    const showsPresence = async (userId?: string): Promise<boolean> => {
      if (!userId) return false
      const { data } = await admin.from('user').select('show_online').eq('user_id', userId).maybeSingle()
      return data?.show_online !== false
    }

    io.use(async (socket: AuthenticatedSocket, next: (err?: Error) => void) => {
      try {
        const token = socket.handshake?.auth?.token

        if (!token) {
          return next(new Error('Authentication error: No token provided'))
        }

        const { data, error } = await supabase.auth.getUser(token)
        if (error || !data.user) {
          return next(new Error('Authentication error: Invalid token'))
        }

        socket.userId = data.user.id
        socket.email = data.user.email
        socket.authenticated = true

        next()
      } catch (error: any) {
        next(new Error('Authentication error: ' + (error?.message || 'unknown')))
      }
    })

    // ============================================================================
    // CONNECTION HANDLER
    // ============================================================================
    io.on('connection', (socket: AuthenticatedSocket) => {
      console.log('[Socket.IO] ✅ Client connected:', socket.id)

      socket.emit('authenticated', {
        success: true,
        userId: socket.userId,
        socketId: socket.id
      })

      const joinChat = async (data: any) => {
        const chatId: string | undefined = data?.chatId
        if (!chatId || !socket.userId) return

        if (!(await isMember(chatId, socket.userId))) {
          socket.emit('chat:error', { chatId, message: 'Not a member of this chat' })
          return
        }

        await socket.join(roomOf(chatId))
        socket.emit('chat:joined', { chatId })
      }

      socket.on('join_chat', joinChat)
      socket.on('chat:join', joinChat)

      const leaveChat = (data: any) => {
        if (data?.chatId) void socket.leave(roomOf(data.chatId))
      }

      socket.on('leave_chat', leaveChat)
      socket.on('chat:leave', leaveChat)

      // Messages are persisted here rather than mirrored between clients, so
      // history survives reconnects and only room members receive them.
      const handleMessage = async (data: any, ack?: (result: any) => void) => {
        const chatId: string | undefined = data?.chatId
        const text: string = (data?.message ?? data?.content ?? '').toString().trim()
        const tempId: string | undefined = data?.tempId ? String(data.tempId) : undefined
        const attachments: string[] = Array.isArray(data?.attachments)
          ? data.attachments.filter((url: unknown) => typeof url === 'string').slice(0, 10)
          : []
        const replyToId: string | null = data?.replyToId ? String(data.replyToId) : null
        const messageType: string = typeof data?.messageType === 'string' ? data.messageType : 'text'
        const forwarded = data?.forwarded === true
        // View Once: the file sits in the private bucket under this chat's folder and the sender's id.
        const viewOnceRaw = data?.viewOnce as { path?: unknown, kind?: unknown } | undefined
        const viewOnce = viewOnceRaw && typeof viewOnceRaw.path === 'string' && (viewOnceRaw.kind === 'image' || viewOnceRaw.kind === 'video')
          ? { path: viewOnceRaw.path, kind: viewOnceRaw.kind as 'image' | 'video' }
          : null
        // End-to-end encrypted text: a Megolm ciphertext the server stores and relays but cannot read.
        let e2ee: Record<string, unknown> | null = null
        if (typeof data?.e2ee === 'string' && data.e2ee.length <= 20_000) {
          try {
            const parsed = JSON.parse(data.e2ee)
            if (parsed?.algorithm === 'm.megolm.v1.aes-sha2' && typeof parsed.ciphertext === 'string' && typeof parsed.session_id === 'string') e2ee = parsed
          } catch { /* rejected below */ }
        }
        const fail = (message: string) => {
          socket.emit('chat:error', { chatId, tempId, message })
          ack?.({ success: false, tempId, error: message })
        }
        try {
          await assertAllowed(socket.userId as string, 'chat')
        } catch (err) {
          return fail((err as { statusMessage?: string }).statusMessage || 'Chat is restricted on your account')
        }

        if (!chatId || !socket.userId) return fail('Invalid message')
        if (viewOnce && (!viewOnce.path.startsWith(`${chatId}/${socket.userId}/`) || viewOnce.path.includes('..') || attachments.length)) {
          return fail('Invalid view once media')
        }
        // Encrypted attachments are .e2ee ciphertext whose keys are inside the Megolm message.
        if (data?.e2ee !== undefined && (!e2ee || text || viewOnce || attachments.some(url => !/\.e2ee(\?|$)/.test(url)))) return fail('Invalid encrypted message')
        if (!text && !attachments.length && !viewOnce && !e2ee) return fail('Invalid message')
        if (text.length > 2000) return fail('Message too long')
        if (!(await isMember(chatId, socket.userId))) return fail('Not a member of this chat')
        const refusal = await contactRefusalInRoom(admin, chatId, socket.userId, 'message')
        if (refusal) return fail(refusal)

        // Disappearing messages are a room-level setting, so the expiry is
        // stamped on write and enforced when history is read.
        const { data: room } = await admin
          .from('chat_rooms')
          .select('disappearing_seconds')
          .eq('id', chatId)
          .maybeSingle()

        const expiresAt = room?.disappearing_seconds
          ? new Date(Date.now() + room.disappearing_seconds * 1000).toISOString()
          : null

        const { data: inserted, error } = await admin
          .from('chat_messages')
          .insert({
            room_id: chatId,
            sender_id: socket.userId,
            message_text: text || null,
            attachment_urls: attachments,
            message_type: viewOnce ? viewOnce.kind : messageType,
            reply_to_id: replyToId,
            expires_at: expiresAt,
            ...(viewOnce ? { is_view_once: true, metadata: { view_once: viewOnce } } : e2ee ? { metadata: { e2ee, ...(forwarded ? { forwarded: true } : {}) } } : forwarded ? { metadata: { forwarded: true } } : {})
          })
          .select('id, created_at')
          .single()

        if (error) return fail('Failed to send message')

        await admin.from('chat_rooms').update({ updated_at: new Date().toISOString() }).eq('id', chatId)
        await markWatermark(chatId, socket.userId, 'last_read_at', inserted.created_at)

        const pageRoom = (await pageRoomsById([chatId])).get(chatId)
        const sender = { ...(await senderOf(socket.userId)), ...pageSenderOverride(pageRoom, socket.userId) }
        let replyTo: { id: string, senderId: string, senderName?: string, content: string | null, e2ee?: string } | undefined
        if (replyToId) {
          const { data: quoted } = await admin
            .from('chat_messages')
            .select('id, sender_id, message_text, metadata, deleted_at, expires_at')
            .eq('id', replyToId)
            .eq('room_id', chatId)
            .maybeSingle()
          if (quoted) {
            const quotedSender = { ...(await senderOf(quoted.sender_id)), ...pageSenderOverride(pageRoom, quoted.sender_id) }
            const quotedGone = Boolean(quoted.deleted_at) || (quoted.expires_at != null && new Date(quoted.expires_at).getTime() <= Date.now())
            const quotedE2ee = quotedGone ? null : (quoted.metadata as { e2ee?: unknown } | null)?.e2ee
            replyTo = { id: quoted.id, senderId: quoted.sender_id, senderName: quotedSender.senderName, content: quotedGone ? null : quoted.message_text, ...(quotedE2ee ? { e2ee: JSON.stringify(quotedE2ee) } : {}) }
          }
        }
        const payload = {
          id: inserted.id,
          replyTo,
          chatId,
          content: text,
          ...(e2ee ? { e2ee: JSON.stringify(e2ee) } : {}),
          attachments,
          messageType: viewOnce ? viewOnce.kind : messageType,
          viewOnce: viewOnce ? { kind: viewOnce.kind, openedByMe: false, openedCount: 0 } : undefined,
          replyToId,
          forwarded,
          expiresAt,
          senderId: socket.userId,
          ...sender,
          timestamp: inserted.created_at,
          tempId
        }

        io?.to(await memberRooms(chatId)).emit('chat:message', payload)
        ack?.({ success: true, ...payload })
      }

      // Editing and deleting are owner-only; deletes are soft so the other
      // members' history stays consistent.
      socket.on('chat:edit', async (data: any, ack?: (result: any) => void) => {
        const chatId: string | undefined = data?.chatId
        const messageId: string | undefined = data?.messageId
        const content: string = (data?.content ?? '').toString().trim()

        if (!chatId || !messageId || !content || !socket.userId) {
          return ack?.({ success: false, error: 'Invalid edit' })
        }
        if (content.length > 2000) return ack?.({ success: false, error: 'Message too long' })

        const { data: original } = await admin
          .from('chat_messages')
          .select('created_at, metadata')
          .eq('id', messageId)
          .eq('room_id', chatId)
          .eq('sender_id', socket.userId)
          .maybeSingle()
        if (!original) return ack?.({ success: false, error: 'Could not edit message' })
        if ((original.metadata as { e2ee?: unknown } | null)?.e2ee) return ack?.({ success: false, error: 'Encrypted messages cannot be edited' })
        if (Date.now() - new Date(original.created_at).getTime() > EDIT_WINDOW_MS) {
          return ack?.({ success: false, error: 'Messages can only be edited within 10 minutes of sending' })
        }

        const editedAt = new Date().toISOString()
        const { data: updated, error } = await admin
          .from('chat_messages')
          .update({ message_text: content, edited_at: editedAt })
          .eq('id', messageId)
          .eq('room_id', chatId)
          .eq('sender_id', socket.userId)
          .is('deleted_at', null)
          .select('id')
          .maybeSingle()

        if (error || !updated) return ack?.({ success: false, error: 'Could not edit message' })

        io?.to(roomOf(chatId)).emit('chat:edited', { chatId, messageId, content, editedAt })
        ack?.({ success: true })
      })

      socket.on('chat:delete', async (data: any, ack?: (result: any) => void) => {
        const chatId: string | undefined = data?.chatId
        const messageId: string | undefined = data?.messageId
        const forEveryone = data?.forEveryone !== false

        if (!chatId || !messageId || !socket.userId) {
          return ack?.({ success: false, error: 'Invalid delete' })
        }

        // Delete for me: any member can hide any message from their own view only.
        if (!forEveryone) {
          if (!(await isMember(chatId, socket.userId))) return ack?.({ success: false, error: 'Not a member of this chat' })
          const { data: row } = await admin
            .from('chat_messages')
            .select('id, metadata')
            .eq('id', messageId)
            .eq('room_id', chatId)
            .maybeSingle()
          if (!row) return ack?.({ success: false, error: 'Message not found' })
          const meta = ((row as { metadata?: Record<string, unknown> | null }).metadata ?? {}) as Record<string, unknown>
          const hiddenFor = new Set(Array.isArray(meta.hidden_for) ? (meta.hidden_for as string[]) : [])
          hiddenFor.add(socket.userId)
          // Write only if nobody deleted it for everyone since we read it; otherwise re-read so stale
          // metadata (e.g. dropped ciphertext) is never written back.
          let { data: hid, error: hideError } = await admin
            .from('chat_messages')
            .update({ metadata: { ...meta, hidden_for: [...hiddenFor] } })
            .eq('id', messageId)
            .is('deleted_at', null)
            .select('id')
          if (!hideError && !hid?.length) {
            const { data: fresh, error: freshError } = await admin.from('chat_messages').select('metadata').eq('id', messageId).maybeSingle()
            if (freshError || !fresh) return ack?.({ success: false, error: 'Could not delete message' })
            const { e2ee: _dropped, ...freshMeta } = ((fresh as { metadata?: Record<string, unknown> | null } | null)?.metadata ?? {}) as Record<string, unknown>
            const hiddenNow = new Set(Array.isArray(freshMeta.hidden_for) ? (freshMeta.hidden_for as string[]) : [])
            hiddenNow.add(socket.userId)
            ;({ data: hid, error: hideError } = await admin.from('chat_messages').update({ metadata: { ...freshMeta, hidden_for: [...hiddenNow] } }).eq('id', messageId).select('id'))
          }
          if (hideError) return ack?.({ success: false, error: 'Could not delete message' })
          io?.to(`user:${socket.userId}`).emit('chat:deleted', { chatId, messageId, forEveryone: false })
          return ack?.({ success: true })
        }

        // Delete for everyone also drops the ciphertext of an encrypted message.
        const { data: current } = await admin.from('chat_messages').select('metadata').eq('id', messageId).eq('room_id', chatId).maybeSingle()
        const { e2ee: _ciphertext, ...keptMeta } = ((current as { metadata?: Record<string, unknown> | null } | null)?.metadata ?? {}) as Record<string, unknown>
        const { data: deleted, error } = await admin
          .from('chat_messages')
          .update({
            deleted_at: new Date().toISOString(),
            deleted_for_everyone: forEveryone,
            message_text: null,
            attachment_urls: [],
            ...(_ciphertext ? { metadata: keptMeta } : {})
          })
          .eq('id', messageId)
          .eq('room_id', chatId)
          .eq('sender_id', socket.userId)
          .select('id')
          .maybeSingle()

        if (error || !deleted) return ack?.({ success: false, error: 'Could not delete message' })

        io?.to(roomOf(chatId)).emit('chat:deleted', { chatId, messageId, forEveryone })
        ack?.({ success: true })
      })

      // Reactions toggle: sending the same emoji again removes it.
      socket.on('chat:react', async (data: any, ack?: (result: any) => void) => {
        const chatId: string | undefined = data?.chatId
        const messageId: string | undefined = data?.messageId
        const emoji: string = (data?.emoji ?? '').toString().slice(0, 16)

        if (!chatId || !messageId || !emoji || !socket.userId) {
          return ack?.({ success: false, error: 'Invalid reaction' })
        }
        if (!(await isMember(chatId, socket.userId))) {
          return ack?.({ success: false, error: 'Not a member of this chat' })
        }

        const { data: existing } = await admin
          .from('chat_message_reactions')
          .select('id')
          .eq('message_id', messageId)
          .eq('user_id', socket.userId)
          .eq('emoji_code', emoji)
          .maybeSingle()

        if (existing) {
          await admin.from('chat_message_reactions').delete().eq('id', existing.id)
        } else {
          await admin
            .from('chat_message_reactions')
            .insert({ message_id: messageId, user_id: socket.userId, emoji_code: emoji })
        }

        io?.to(roomOf(chatId)).emit('chat:reaction', {
          chatId,
          messageId,
          emoji,
          userId: socket.userId,
          removed: Boolean(existing)
        })
        ack?.({ success: true, removed: Boolean(existing) })
      })

      socket.on('chat:message', handleMessage)
      socket.on('send_message', handleMessage)

      // Receipts: the recipient reports having received (delivered) or opened
      // (read) a chat; the room is told so senders can show ticks.
      const handleReceipt =
        (column: 'last_delivered_at' | 'last_read_at', event: string) => async (data: any) => {
          const chatId: string | undefined = data?.chatId
          if (!chatId || !socket.userId) return
          if (!(await isMember(chatId, socket.userId))) return

          const at = data?.at ? new Date(data.at).toISOString() : new Date().toISOString()
          await markWatermark(chatId, socket.userId, column, at)
          if (column === 'last_read_at' && !(await readReceiptsOn(admin as never, socket.userId))) return
          io?.to(await memberRooms(chatId)).emit(event, { chatId, userId: socket.userId, at })
        }

      socket.on('chat:delivered', handleReceipt('last_delivered_at', 'chat:delivered'))
      socket.on('chat:read', handleReceipt('last_read_at', 'chat:read'))

      // Typing fires per keystroke, so the sender's name is resolved once per
      // connection rather than on every event.
      let typingName: string | undefined
      const typingSenderName = async () => {
        if (!typingName && socket.userId) {
          typingName = (await senderOf(socket.userId)).senderName
        }
        return typingName || 'Someone'
      }

      const handleTyping = async (data: any) => {
        if (!data?.chatId) return
        const isTyping = data?.isTyping !== false
        socket.to(roomOf(data.chatId)).emit(isTyping ? 'chat:typing' : 'chat:stop-typing', {
          userId: socket.userId,
          username: await typingSenderName(),
          chatId: data.chatId
        })
      }

      socket.on('chat:typing', handleTyping)
      socket.on('typing', handleTyping)

      socket.on('chat:stop-typing', async (data: any) => {
        if (!data?.chatId) return
        socket.to(roomOf(data.chatId)).emit('chat:stop-typing', {
          userId: socket.userId,
          username: await typingSenderName(),
          chatId: data.chatId
        })
      })

      const handleRecording = (isRecording: boolean) => async (data: any) => {
        if (!data?.chatId || !socket.userId) return
        socket.to(roomOf(data.chatId)).emit('chat:recording', {
          userId: socket.userId,
          username: await typingSenderName(),
          chatId: data.chatId,
          isRecording
        })
      }

      socket.on('voice_message_start', handleRecording(true))
      socket.on('voice_message_stop', handleRecording(false))

      if (socket.userId) void socket.join(`user:${socket.userId}`)

      registerCallHandlers({ io: io!, admin, socket, isMember })

      // Universe is a single global room; membership is open to any
      // authenticated user, so only the message itself is validated.
      const universeRoom = 'universe'

      const emitUniverseCount = () => {
        const count = io?.sockets.adapter.rooms.get(universeRoom)?.size ?? 0
        io?.to(universeRoom).emit('universe:online-count', { count })
      }

      socket.on('universe:join', async () => {
        await socket.join(universeRoom)
        emitUniverseCount()
      })

      socket.on('universe:leave', async () => {
        await socket.leave(universeRoom)
        emitUniverseCount()
      })

      socket.on('universe:send-message', async (data: any, ack?: (result: any) => void) => {
        const content: string = (data?.content ?? '').toString().trim()
        const tempId: string | undefined = data?.tempId ? String(data.tempId) : undefined
        const fail = (message: string) => {
          socket.emit('universe:error', { tempId, message })
          ack?.({ success: false, tempId, error: message })
        }

        if (!socket.userId || !content) return fail('Invalid message')
        if (content.length > 2000) return fail('Message too long')

        const { data: inserted, error } = await admin
          .from('universe_messages')
          .insert({
            user_id: socket.userId,
            content,
            country: data?.country || null,
            interest: data?.interest || null,
            language: data?.language || 'en'
          })
          .select('id, content, country, interest, language, created_at')
          .single()

        if (error) return fail('Failed to send message')

        const sender = await senderOf(socket.userId)
        const payload = {
          ...inserted,
          user_id: socket.userId,
          username: sender.senderName,
          avatar: sender.senderAvatar,
          tempId
        }

        io?.to(universeRoom).emit('universe:message', payload)
        ack?.({ success: true, ...payload })
      })

      socket.on('presence:online', async () => {
        if (!(await showsPresence(socket.userId))) return
        io?.emit('presence:online', { userId: socket.userId, timestamp: new Date().toISOString() })
      })

      socket.on('presence:offline', async () => {
        if (!(await showsPresence(socket.userId))) return
        io?.emit('presence:offline', { userId: socket.userId, timestamp: new Date().toISOString() })
      })

      socket.on('notification:send', (data: any) => {
        io?.emit('notification:received', { ...data, senderId: socket.userId, timestamp: new Date().toISOString() })
      })

      socket.on('disconnect', async () => {
        if (!(await showsPresence(socket.userId))) return
        io?.emit('presence:offline', { userId: socket.userId, timestamp: new Date().toISOString() })
      })
    })

    console.log('[Socket.IO] ✅ Socket.IO server initialized successfully via Nitro router')
  } catch (error: any) {
    console.error('[Socket.IO] ❌ Failed to initialize Socket.IO:', error?.message)
  }
})
