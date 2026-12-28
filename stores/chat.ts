// stores/chat.ts
import { defineStore } from 'pinia'
import { isE2eeFileList } from '~/utils/e2ee-file'
import { ref } from 'vue'
import { chatService } from '~/services/chatService'
import { chatCacheService } from '~/services/chatCacheService'
import type { ChatMessage, Chat, User, Translation, Gift, TypingUser } from '~/types/chat'

const decrypting = new Set<string>()

export const useChatStore = defineStore('chat', {
  state: () => ({
    messages: new Map<string, ChatMessage[]>(),
    chats: new Map<string, Chat>(),
    chatList: [] as string[],
    onlineUsers: new Map<string, User>(),
    typingUsers: new Map<string, TypingUser>(),
    translations: new Map<string, Translation>(),
    gifts: new Map<string, Gift>(),
    userBalance: 0,
    currentChatId: null as string | null,
    isConnected: false,
    isLoading: false,
    error: null as string | null,
    unreadCounts: new Map<string, number>(),
    isCached: false
  }),

  getters: {
    currentChatMessages: (state) => state.currentChatId ? (state.messages.get(state.currentChatId) || []) : [],
    onlineUsersCount: (state) => state.onlineUsers.size,
    currentChatTypingUsers: (state) =>
      Array.from(state.typingUsers.values()).filter(
        (typing) => typing.chatId === state.currentChatId && typing.isTyping
      ),
    currentChatTranslations: (state) => Array.from(state.translations.values()),
    currentChatGifts: (state) => Array.from(state.gifts.values()),
    sortedChats: (state) => state.chatList
      .map(id => state.chats.get(id))
      .filter((c): c is Chat => !!c)
      .sort((a, b) => (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0) || (b.lastMessageTime || 0) - (a.lastMessageTime || 0)),
    totalUnreadCount: (state) => Array.from(state.unreadCounts.values()).reduce((a, b) => a + b, 0)
  },

  actions: {
    // --- Data Persistence ---
    async cacheChatState() {
      chatCacheService.save('chat_state_cache', {
        ownerId: useSupabaseUser().value?.id ?? null,
        chatList: this.chatList,
        chats: Object.fromEntries(this.chats),
        currentChatId: this.currentChatId,
        userBalance: this.userBalance,
        unreadCounts: Object.fromEntries(this.unreadCounts),
        // Last 40 messages of the 15 most recent chats, so opening a chat is instant.
        messages: Object.fromEntries(this.chatList.slice(0, 15)
          .filter(id => this.messages.has(id))
          .map(id => [id, this.messages.get(id)!.slice(-40)]))
      })
      this.isCached = true
    },

    async restoreChatState() {
      const cached = chatCacheService.load('chat_state_cache')
      // The cache is per device; never show another account's chats after switching users.
      if (!cached || !cached.ownerId || cached.ownerId !== useSupabaseUser().value?.id) return
      this.chatList = cached.chatList || []
      this.chats = new Map(Object.entries(cached.chats))
      if (cached.messages) {
        for (const [id, list] of Object.entries(cached.messages as Record<string, ChatMessage[]>)) {
          if (!this.messages.has(id)) this.messages.set(id, list)
        }
      }
      this.userBalance = cached.userBalance
      this.unreadCounts = new Map(Object.entries(cached.unreadCounts))
      this.isCached = true
    },

    // --- Network Actions (Delegated to Services) ---
    async loadMessages(chatId: string) {
      this.isLoading = true
      try {
        const messages = await chatService.getMessages(chatId)
        this.addMessages(chatId, messages)
      } catch (err: any) {
        this.error = err.message
      } finally {
        this.isLoading = false
      }
    },

    async sendMessage(chatId: string, content: string) {
      return await chatService.sendMessage(chatId, content)
    },

    // --- State Mutations ---
    addMessage(message: ChatMessage) {
      const chatId = message.chatId
      if (!chatId) return

      const msgs = this.messages.get(chatId) || []
      // The sender sees its own message twice (optimistic echo, then the
      // server broadcast); reconcile on tempId, then on id.
      const index = msgs.findIndex(
        (existing) =>
          existing.id === message.id ||
          (message.tempId !== undefined && existing.id === message.tempId)
      )

      // The server echo of our own encrypted message carries only ciphertext; keep the text we typed.
      const merge = (existing: ChatMessage) => message.e2ee && !message.content && existing.content && existing.status
        ? { ...existing, ...message, content: existing.content, e2eeState: 'ok' as const }
        : { ...existing, ...message }
      const next = index >= 0
        ? msgs.map((existing, i) => (i === index ? merge(existing) : existing))
        : [...msgs, message]

      this.messages.set(chatId, next.sort((a, b) => a.timestamp - b.timestamp))
      this.cacheChatState()
      void this.revealEncrypted(chatId)
    },

    /** Decrypts end-to-end encrypted messages of a chat on this device; quotes reuse the decrypted original. */
    async revealEncrypted(chatId: string) {
      if (!import.meta.client) return
      const uid = useSupabaseUser().value?.id
      const pending = (this.messages.get(chatId) || []).filter(m => m.e2ee && m.e2eeState !== 'ok' && !decrypting.has(m.id))
      if (uid && pending.length) {
        const { e2eeDecrypt } = await import('~/composables/use-e2ee')
        for (const m of pending) {
          decrypting.add(m.id)
          if (!m.e2eeState) this.updateMessage(chatId, m.id, { e2eeState: 'pending', content: 'Decrypting…' })
          const content = await e2eeDecrypt(uid, { id: m.id, chatId, senderId: m.senderId, timestamp: m.timestamp, e2ee: m.e2ee! }).catch(() => null)
          decrypting.delete(m.id)
          this.updateMessage(chatId, m.id, content && typeof content.body === 'string'
            ? { content: content.body, e2eeState: 'ok', ...(isE2eeFileList(content.files) ? { e2eeFiles: content.files } : {}) }
            : { content: 'Encrypted message. It can only be read on the device it was sent to.', e2eeState: 'failed' })
        }
      }
      const list = this.messages.get(chatId) || []
      const byId = new Map(list.map(m => [m.id, m]))
      const quoted = new Map<string, string>()
      for (const m of list) {
        const q = m.replyTo
        if (!q?.e2ee || q.content || quoted.has(q.id)) continue
        const original = byId.get(q.id)
        if (original?.e2eeState === 'ok') quoted.set(q.id, original.content)
        else if (uid && !original && !decrypting.has(`q:${q.id}`)) {
          // The quoted message is older than the loaded page: decrypt the quote's own ciphertext.
          decrypting.add(`q:${q.id}`)
          const { e2eeDecrypt } = await import('~/composables/use-e2ee')
          const content = await e2eeDecrypt(uid, { id: q.id, chatId, senderId: q.senderId, timestamp: 0, e2ee: q.e2ee }).catch(() => null)
          decrypting.delete(`q:${q.id}`)
          if (content && typeof content.body === 'string') quoted.set(q.id, content.body)
        }
      }
      if (quoted.size) {
        this.messages.set(chatId, (this.messages.get(chatId) || []).map(m => (m.replyTo && quoted.has(m.replyTo.id) && !m.replyTo.content
          ? { ...m, replyTo: { ...m.replyTo, content: quoted.get(m.replyTo.id)! } }
          : m)))
        this.cacheChatState()
      }
    },

    setTyping(
      chatId: string,
      userId: string,
      username: string,
      isTyping: boolean,
      activity: 'typing' | 'recording' = 'typing'
    ) {
      const key = `${chatId}:${userId}`
      if (isTyping) this.typingUsers.set(key, { userId, username, isTyping, chatId, activity })
      else this.typingUsers.delete(key)
    },

    /**
     * Applies a delivery/read watermark: every own message at or before `at`
     * moves to that status. Statuses only ever move forward.
     */
    applyReceipt(chatId: string, at: string, status: 'delivered' | 'read', ownUserId: string) {
      const msgs = this.messages.get(chatId)
      if (!msgs) return

      const rank = { sending: 0, failed: 0, sent: 1, delivered: 2, read: 3 } as const
      const watermark = new Date(at).getTime()

      this.messages.set(
        chatId,
        msgs.map((message) => {
          if (message.senderId !== ownUserId || message.timestamp > watermark) return message
          const current = message.status ?? 'sent'
          return rank[current] >= rank[status] ? message : { ...message, status }
        })
      )
    },

    addMessages(chatId: string, messages: ChatMessage[]) {
      // Keep text this device already decrypted instead of decrypting the history again.
      const known = new Map((this.messages.get(chatId) || []).filter(m => m.e2eeState === 'ok').map(m => [m.id, m]))
      const merged = messages.map((m) => {
        const k = m.e2ee ? known.get(m.id) : undefined
        return k ? { ...m, content: k.content, e2eeState: 'ok' as const, ...(k.e2eeFiles ? { e2eeFiles: k.e2eeFiles } : {}) } : m
      })
      this.messages.set(chatId, merged.sort((a, b) => a.timestamp - b.timestamp))
      this.cacheChatState()
      void this.revealEncrypted(chatId)
    },

    setLoading(value: boolean) {
      this.isLoading = value
    },

    setConnected(value: boolean) {
      this.isConnected = value
    },

    setError(message: string | null) {
      this.error = message
    },

    setCurrentChat(chatId: string | null) {
      this.currentChatId = chatId
    },

    updateUserBalance(delta: number) {
      this.userBalance += delta
    },

    addChat(chat: Chat) {
      this.chats.set(chat.id, chat)
      if (!this.chatList.includes(chat.id)) this.chatList = [chat.id, ...this.chatList]
      this.cacheChatState()
    },

    addChats(chats: Chat[]) {
      for (const chat of chats) {
        this.chats.set(chat.id, chat)
        if (chat.unreadCount !== undefined) this.unreadCounts.set(chat.id, chat.unreadCount)
        if (!this.chatList.includes(chat.id)) this.chatList.push(chat.id)
      }
      this.cacheChatState()
    },

    updateMessage(chatId: string, messageId: string, patch: Partial<ChatMessage>) {
      const msgs = this.messages.get(chatId)
      if (!msgs) return
      this.messages.set(
        chatId,
        msgs.map(m => (m.id === messageId ? { ...m, ...patch } : m))
      )
      // Keep the on-disk copy in step (edits, deletes for everyone, removed attachments).
      this.cacheChatState()
    },

    removeMessage(chatId: string, messageId: string) {
      const msgs = this.messages.get(chatId)
      if (!msgs) return
      this.messages.set(chatId, msgs.filter(m => m.id !== messageId))
      this.cacheChatState()
    },

    reset() {
      this.$reset()
      chatCacheService.remove('chat_state_cache')
    }
  }
})

export const recentEmojis = ref<string[]>(JSON.parse(localStorage.getItem('recentEmojis') || '[]'))
export const addRecentEmoji = (emoji: string) => {
  recentEmojis.value = [emoji, ...recentEmojis.value.filter(e => e !== emoji)].slice(0, 20)
  localStorage.setItem('recentEmojis', JSON.stringify(recentEmojis.value))
}

// Add a map for trade-specific drafts or history
export const tradeMessages = ref<Record<string, any[]>>({})
export const saveTradeMessages = (id: string, msgs: any[]) => {
  tradeMessages.value[id] = msgs
  localStorage.setItem(`trade_${id}`, JSON.stringify(msgs))
}
