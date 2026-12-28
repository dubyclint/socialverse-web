// composables/use-chat.ts
import { computed } from 'vue'
import { useSocket } from '~/composables/use-socket'
import { useUserSettings } from '~/composables/use-user-settings'

interface ChatMessagePayload {
  content: string
  e2ee?: string
  recipientId?: string
  tempId?: string
  timestamp?: number
  attachments?: string[]
  replyToId?: string
  messageType?: string
  forwarded?: boolean
  viewOnce?: { path: string, kind: 'image' | 'video' }
}

export interface IncomingChatMessage {
  id: string
  chatId: string
  content: string
  e2ee?: string
  senderId: string
  senderName?: string
  senderAvatar?: string
  senderPageId?: string
  timestamp: string
  tempId?: string
  attachments?: string[]
  messageType?: string
  replyToId?: string | null
  replyTo?: { id: string, senderId: string, senderName?: string, content: string | null, e2ee?: string }
  gift?: { name: string, quantity: number }
  forwarded?: boolean
  expiresAt?: string | null
  viewOnce?: { kind: 'image' | 'video', openedByMe?: boolean, openedCount?: number }
}

export interface ChatEditEvent {
  chatId: string
  messageId: string
  content: string
  editedAt: string
}

export interface ChatDeleteEvent {
  chatId: string
  messageId: string
  forEveryone: boolean
}

export interface ChatReactionEvent {
  chatId: string
  messageId: string
  emoji: string
  userId: string
  removed: boolean
}

export interface ChatSendAck {
  success: boolean
  id?: string
  tempId?: string
  timestamp?: string
  error?: string
}

export interface ChatReceipt {
  chatId: string
  userId: string
  at: string
}

export interface ChatTypingEvent {
  chatId: string
  userId: string
  username?: string
}

export interface ChatRecordingEvent {
  chatId: string
  userId: string
  username?: string
  isRecording: boolean
}

// Rooms are per connection on the server, so joined chats are re-joined
// after every reconnect.
const joinedChats = new Set<string>()
let rejoinBound = false

// Realtime chat glue over the Socket.IO orchestrator (`useSocket`).
export const useChat = () => {
  const socket = useSocket()
  const subscriptions: Array<[string, (data: any) => void]> = []

  const listen = <T>(event: string, handler: (data: T) => void) => {
    socket.on(event, handler)
    subscriptions.push([event, handler])
  }

  /** Removes every listener registered through this instance. */
  const dispose = () => {
    for (const [event, handler] of subscriptions) socket.off(event, handler)
    subscriptions.length = 0
  }

  if (!rejoinBound) {
    rejoinBound = true
    socket.on('connect', () => {
      for (const chatId of joinedChats) socket.emit('chat:join', { chatId })
    })
  }

  const initialize = async () => {
    await socket.connect()
  }

  /**
   * Resolves with the server's acknowledgement so the optimistic bubble can
   * flip from "sending" to "sent" (or "failed").
   */
  const sendMessage = (chatId: string, payload: ChatMessagePayload): Promise<ChatSendAck> =>
    new Promise((resolve) => {
      let settled = false
      const done = (ack: ChatSendAck) => {
        if (settled) return
        settled = true
        resolve(ack)
      }

      const timer = setTimeout(
        () => done({ success: false, tempId: payload.tempId, error: 'Timed out' }),
        15000
      )

      socket.emit('chat:message', { chatId, ...payload }, (ack: ChatSendAck) => {
        clearTimeout(timer)
        done(ack || { success: false, tempId: payload.tempId, error: 'No acknowledgement' })
      })
    })

  const joinChat = (chatId: string) => {
    joinedChats.add(chatId)
    socket.emit('chat:join', { chatId })
  }

  const leaveChat = (chatId: string) => {
    joinedChats.delete(chatId)
    socket.emit('chat:leave', { chatId })
  }

  const onMessage = (handler: (message: IncomingChatMessage) => void) => {
    listen('chat:message', handler)
  }

  const onTyping = (handler: (event: ChatTypingEvent, isTyping: boolean) => void) => {
    listen('chat:typing', (event: ChatTypingEvent) => handler(event, true))
    listen('chat:stop-typing', (event: ChatTypingEvent) => handler(event, false))
  }

  const onRecording = (handler: (event: ChatRecordingEvent, isRecording: boolean) => void) => {
    listen('chat:recording', (event: ChatRecordingEvent) => handler(event, event.isRecording))
  }

  const onReceipt = (handler: (receipt: ChatReceipt, kind: 'delivered' | 'read') => void) => {
    listen('chat:delivered', (receipt: ChatReceipt) => handler(receipt, 'delivered'))
    const { settings } = useUserSettings()
    listen('chat:read', (receipt: ChatReceipt) => {
      if (settings.value.privacy.readReceipts !== false) handler(receipt, 'read')
    })
  }

  const sendTyping = (chatId: string, isTyping: boolean) => {
    socket.emit('chat:typing', { chatId, isTyping })
  }

  const markDelivered = (chatId: string) => {
    socket.emit('chat:delivered', { chatId })
  }

  const markRead = (chatId: string) => {
    socket.emit('chat:read', { chatId })
  }

  const editMessage = (chatId: string, messageId: string, content: string): Promise<{ success: boolean, error?: string }> =>
    new Promise((resolve) => {
      const timer = setTimeout(() => resolve({ success: false, error: 'Timed out' }), 15000)
      socket.emit('chat:edit', { chatId, messageId, content }, (ack: { success: boolean, error?: string }) => {
        clearTimeout(timer)
        resolve(ack || { success: false, error: 'No acknowledgement' })
      })
    })

  const deleteMessage = (chatId: string, messageId: string, forEveryone = true) =>
    new Promise<{ success: boolean, error?: string }>((resolve) => {
      const timer = setTimeout(() => resolve({ success: false, error: 'Timed out' }), 10_000)
      socket.emit('chat:delete', { chatId, messageId, forEveryone }, (ack: { success: boolean, error?: string }) => {
        clearTimeout(timer)
        resolve(ack || { success: false, error: 'No acknowledgement' })
      })
    })

  const reactToMessage = (chatId: string, messageId: string, emoji: string) => {
    socket.emit('chat:react', { chatId, messageId, emoji })
  }

  const onEdited = (handler: (event: ChatEditEvent) => void) => {
    listen('chat:edited', handler)
  }

  const onDeleted = (handler: (event: ChatDeleteEvent) => void) => {
    listen('chat:deleted', handler)
  }

  const onReaction = (handler: (event: ChatReactionEvent) => void) => {
    listen('chat:reaction', handler)
  }

  const onViewOnceOpened = (handler: (event: { chatId: string, messageId: string, userId: string }) => void) => {
    listen('chat:view-once-opened', handler)
  }

  const onDisappearing = (handler: (event: { chatId: string, seconds: number }) => void) => {
    listen('chat:disappearing', handler)
  }

  const disconnect = () => {
    void socket.disconnect()
  }

  return {
    isConnected: socket.isConnected,
    initialize,
    joinChat,
    leaveChat,
    onMessage,
    onTyping,
    onRecording,
    onReceipt,
    dispose,
    sendTyping,
    markDelivered,
    markRead,
    sendMessage,
    editMessage,
    deleteMessage,
    reactToMessage,
    onEdited,
    onDeleted,
    onReaction,
    onViewOnceOpened,
    onDisappearing,
    disconnect
  }
}

export const useChatApi = () => { // Renamed from useApi
  // 1. Unified Store Resolver
  let _cachedUserStore: any = null

  const getUserStore = async () => {
    if (_cachedUserStore) return _cachedUserStore
    // Import the unified store
    const { useUserStore } = await import('~/stores/user')
    _cachedUserStore = useUserStore()
    return _cachedUserStore
  }

  // Helper for synchronous checks
  const getActiveUserStoreSync = () => _cachedUserStore

  // 2. Request headers. Same-origin `/api/*` calls carry the Supabase SSR cookie,
  // so no Authorization header is needed.
  const getAuthHeaders = (): Record<string, string> => ({
    'Content-Type': 'application/json'
  })

  // 3. Updated User ID Retrieval
  const getUserId = (): string | null => {
    const userStore = getActiveUserStoreSync()
    return userStore?.userId || null
  }

  // 4. Mapped State Objects
  // Using computed properties to ensure reactivity when the store is initialized
  const profile = computed(() => getActiveUserStoreSync()?.profile || null)
  const posts = computed(() => getActiveUserStoreSync()?.posts || [])
  const notifications = computed(() => getActiveUserStoreSync()?.notifications || [])

  return { 
    profile, 
    posts, 
    notifications, 
    getUserId, 
    getAuthHeaders, 
    getUserStore 
  }
}
