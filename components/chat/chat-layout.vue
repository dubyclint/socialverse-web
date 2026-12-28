<template>
  <div
    class="chat-layout"
    :class="{ 'in-chat': chatStore.currentChatId }"
  >
    <!-- Connection Status Indicator -->
    <div
      v-if="!chatStore.isConnected"
      class="connection-banner"
    >
      <Icon name="alert-circle" />
      <span>Connecting to chat...</span>
    </div>

    <!-- Chat Header -->
    <div class="chat-header">
      <div class="header-left">
        <h1>{{ $t('chat.messages') }}</h1>
        <span
          v-if="chatStore.onlineUsersCount > 0"
          class="online-count"
        >
          {{ chatStore.onlineUsersCount }} online
        </span>
      </div>
      <div class="header-right">
        <div
          v-if="chatStore.userBalance > 0"
          class="balance-display"
        >
          <Icon
            name="gift"
            size="18"
          />
          <span>{{ chatStore.userBalance }} PEW</span>
        </div>
        <button
          class="btn-icon"
          title="New Chat"
          @click="openNewChat"
        >
          <Icon name="plus" />
        </button>
        <button
          class="btn-icon"
          title="Settings"
          @click="openSettings"
        >
          <Icon name="settings" />
        </button>
      </div>
    </div>

    <!-- Main Content -->
    <div
      class="chat-content"
      :class="{ 'has-active': chatStore.currentChatId }"
    >
      <!-- Chat List Sidebar -->
      <div class="chat-sidebar">
        <!-- Search Bar -->
        <div class="search-bar">
          <Icon name="search" />
          <input 
            v-model="searchQuery"
            type="text" 
            :placeholder="$t('chat.searchChats')"
            @input="filterChats"
          >
        </div>

        <!-- Chat List -->
        <div class="chat-list">
          <div
            v-if="filteredChats.length === 0"
            class="empty-state"
          >
            <p>No chats yet. Start a conversation!</p>
          </div>

          <div 
            v-for="chat in filteredChats"
            :key="chat.id"
            class="chat-item"
            :class="{ active: chatStore.currentChatId === chat.id }"
            @click="selectChat(chat.id)"
          >
            <!-- Chat Avatar -->
            <div
              class="chat-avatar"
              :class="{ 'status-ring': hasUnseen(chat.userId) }"
              @click.stop="hasUnseen(chat.userId) ? navigateTo(`/status?u=${chat.userId}`) : selectChat(chat.id)"
            >
              <img 
                :src="chat.avatar || '/default-avatar.svg'"
                :alt="chat.name"
              >
              <div
                v-if="isUserOnline(chat)"
                class="online-indicator"
              />
            </div>

            <!-- Chat Info -->
            <div class="chat-info">
              <div class="chat-header-row">
                <h3>
                  {{ chat.name }}<VerifiedBadge
                    v-if="chat.isVerified"
                    :type="chat.verifiedType"
                    :size="16"
                  />
                </h3>
                <span
                  v-if="chat.lastMessageTime"
                  class="time"
                >
                  {{ formatTime(chat.lastMessageTime) }}
                </span>
              </div>
              <p class="last-message">
                {{ chat.lastMessage || 'No messages yet' }}
              </p>
            </div>

            <!-- Unread Badge -->
            <div
              v-if="(chatStore.unreadCounts.get(chat.id) ?? 0) > 0"
              class="unread-badge"
            >
              {{ (chatStore.unreadCounts.get(chat.id) ?? 0) > 99 ? '99+' : chatStore.unreadCounts.get(chat.id) }}
            </div>
          </div>
        </div>
      </div>

      <!-- Chat Session -->
      <div class="chat-session">
        <div
          v-if="!chatStore.currentChatId"
          class="empty-chat"
        >
          <Icon
            name="message-circle"
            size="64"
          />
          <h2>{{ $t('chat.selectChat') }}</h2>
          <p>Choose a conversation from the list or start a new one</p>
        </div>

        <ChatSession 
          v-else
          :chat="currentChat"
          :current-user="{ id: currentUserId }"
          :messages="chatStore.currentChatMessages"
          :typing-users="chatStore.currentChatTypingUsers"
          :translations="chatStore.currentChatTranslations"
          :gifts="chatStore.currentChatGifts"
          @send-message="sendMessage"
          @typing="handleTyping"
          @edit-message="editMessage"
          @delete-message="deleteMessage"
          @react-message="reactToMessage"
          @translate-message="translateMessage"
          @forward-message="openForward"
          @start-call="handleStartCall"
          @membership-changed="onMembershipChanged"
          @blocked="handleBlocked"
          @cleared="reloadMessages"
          @back="closeChat"
        />
      </div>
    </div>

    <!-- Modals -->
    <div
      v-if="forwarding"
      class="new-chat-overlay"
      @click.self="forwarding = null"
    >
      <div class="new-chat-modal">
        <div class="new-chat-header">
          <h3>Forward to…</h3>
          <button
            class="btn-icon"
            @click="forwarding = null"
          >
            <Icon name="x" />
          </button>
        </div>
        <input
          v-model="forwardSearch"
          class="new-chat-search"
          type="text"
          :placeholder="$t('chat.searchConversations')"
        >
        <p
          v-if="forwardError"
          class="new-chat-hint"
        >
          {{ forwardError }}
        </p>
        <ul class="new-chat-results">
          <li
            v-for="target in forwardTargets"
            :key="target.id"
          >
            <button
              class="new-chat-result"
              :disabled="forwardSent.has(target.id)"
              @click="forwardTo(target.id)"
            >
              <img
                :src="target.avatar || '/default-avatar.svg'"
                alt=""
                class="new-chat-avatar"
              >
              <span class="new-chat-name">{{ target.name }}</span>
              <span class="new-chat-username">{{ forwardSent.has(target.id) ? 'Sent' : target.type === 'group' ? 'Group' : '' }}</span>
            </button>
          </li>
        </ul>
      </div>
    </div>

    <div
      v-if="showNewChat"
      class="new-chat-overlay"
      @click.self="closeNewChat"
    >
      <div class="new-chat-modal">
        <div class="new-chat-header">
          <h3>New chat</h3>
          <button
            class="btn-icon"
            @click="closeNewChat"
          >
            <Icon name="x" />
          </button>
        </div>
        <button
          type="button"
          class="new-chat-option"
          @click="closeNewChat(); openGroupCreator()"
        >
          <span class="new-chat-option-icon"><Icon
            name="users"
            size="18"
          /></span>
          <span class="new-chat-option-text"><strong>Create new group</strong><small>Pick members, name and photo</small></span>
          <Icon
            name="chevron-right"
            size="16"
            class="new-chat-chevron"
          />
        </button>
        <div class="new-chat-search-wrap">
          <Icon
            name="search"
            size="16"
          />
          <input
            v-model="userSearch"
            class="new-chat-search"
            type="search"
            placeholder="Search friends, contacts or conversations"
            @input="searchUsers"
          >
        </div>
        <div class="new-chat-body">
          <template v-if="conversationResults.length">
            <h4 class="new-chat-section">
              Conversations
            </h4>
            <ul class="new-chat-results">
              <li
                v-for="chat in conversationResults"
                :key="chat.id"
              >
                <button
                  class="new-chat-result"
                  @click="closeNewChat(); selectChat(chat.id)"
                >
                  <img
                    :src="chat.avatar || '/default-avatar.svg'"
                    alt=""
                    class="new-chat-avatar"
                  >
                  <span class="new-chat-text"><span class="new-chat-name">{{ chat.name }}</span><span class="new-chat-username">{{ chat.type === 'group' ? 'Group' : chat.lastMessage || 'Direct message' }}</span></span>
                </button>
              </li>
            </ul>
          </template>
          <h4 class="new-chat-section">
            {{ userSearch.trim() ? 'Friends & contacts' : 'Your friends & contacts' }}
          </h4>
          <p
            v-if="isSearching"
            class="new-chat-hint"
          >
            Searching…
          </p>
          <p
            v-else-if="userResults.length === 0"
            class="new-chat-hint"
          >
            No one in your contacts matches. Direct messages are limited to people you follow, your
            contacts and existing conversations — use Find Friends to meet someone new.
          </p>
          <ul class="new-chat-results">
            <li
              v-for="result in userResults"
              :key="result.user_id"
            >
              <button
                class="new-chat-result"
                :disabled="isStartingChat"
                @click="startDirectChat(result.user_id)"
              >
                <img
                  :src="result.avatar_url || '/default-avatar.svg'"
                  alt=""
                  class="new-chat-avatar"
                >
                <span class="new-chat-text"><span class="new-chat-name">{{ result.display_name || result.username }}</span><span class="new-chat-username">@{{ result.username }}</span></span>
                <Icon
                  name="message-circle"
                  size="16"
                  class="new-chat-chevron"
                />
              </button>
            </li>
          </ul>

          <div
            v-if="suggestions.length"
            class="new-chat-suggestions"
          >
            <h4 class="new-chat-section">
              Suggestions
            </h4>
            <ul class="new-chat-results">
              <li
                v-for="person in suggestions"
                :key="person.id"
              >
                <NuxtLink
                  class="new-chat-result"
                  :to="`/profile/${person.username}`"
                  @click="closeNewChat"
                >
                  <img
                    :src="person.avatar_url || '/default-avatar.svg'"
                    alt=""
                    class="new-chat-avatar"
                  >
                  <span class="new-chat-text"><span class="new-chat-name">{{ person.full_name }}</span><span class="new-chat-username">
                    {{ person.mutual_count ? `${person.mutual_count} mutual` : person.location || `@${person.username}` }}
                  </span></span>
                </NuxtLink>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>

    <CreateGroup 
      v-if="showGroupCreator"
      @close="showGroupCreator = false"
      @create="createGroup"
    />

    <ChatSettings 
      v-if="showSettings"
      @close="showSettings = false"
    />
  </div>
</template>

<script setup lang="ts">
import { e2eeEncrypt, startE2ee } from '~/composables/use-e2ee'
import { useStatusRings } from '~/composables/useStatusRings'
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useChatStore } from '~/stores/chat'
import { useChat } from '~/composables/use-chat'
import { useWebrtcCall } from '~/composables/use-webrtc-call'
import type { ApiResponse } from '~/types/api'
import type { Chat, ChatMessage, QuotedMessage } from '~/types/chat'
import type { E2eeFile } from '~/utils/e2ee-file'

interface SendMessagePayload {
  content: string
  recipientId?: string
  attachments?: string[]
  replyTo?: QuotedMessage
  messageType?: ChatMessage['messageType']
  viewOnce?: { path: string, kind: 'image' | 'video' }
  chatId?: string
  /** Keys of end-to-end encrypted attachments; sent only inside the encrypted message. */
  e2eeFiles?: E2eeFile[]
}

interface DirectoryUser {
  user_id: string
  username: string
  display_name: string | null
  avatar_url: string | null
  is_verified: boolean
}

interface SuggestedUser {
  id: string
  username: string
  full_name: string
  avatar_url: string
  location: string | null
  mutual_count: number
}

// Chat store initialized
const chatStore = useChatStore()
const { hasUnseen } = useStatusRings()
const route = useRoute()
const { refresh: refreshUnread } = useUnreadCounts()
const router = useRouter()
const currentUser = useSupabaseUser()
const currentUserId = computed(() => currentUser.value?.id ?? null)

// Chat composable for WebSocket/Realtime events
const { 
  isConnected,
  initialize, 
  joinChat,
  leaveChat,
  onMessage,
  onTyping,
  onRecording,
  dispose,
  onReceipt,
  sendTyping,
  markDelivered,
  markRead,
  sendMessage: emitMessage, 
  editMessage: emitEditMessage,
  deleteMessage: emitDeleteMessage,
  reactToMessage: emitReaction,
  onEdited,
  onViewOnceOpened,
  onDisappearing,
  onDeleted,
  onReaction
} = useChat()

watch(isConnected, connected => chatStore.setConnected(connected), { immediate: true })

const { startCall } = useWebrtcCall()

const handleStartCall = async (payload: {
  targetUserId: string | null
  chatId: string
  callType: 'audio' | 'video'
}) => {
  const chat = chatStore.chats.get(payload.chatId)
  const isGroup = chat?.type === 'group'
  await startCall({
    chatId: payload.chatId,
    targetUserIds: payload.targetUserId ? [payload.targetUserId] : undefined,
    callType: payload.callType,
    peerName: isGroup ? undefined : chat?.name,
    peerAvatar: isGroup ? undefined : chat?.avatar
  })
}

const searchQuery = ref('')
const showGroupCreator = ref(false)
const showNewChat = ref(false)
const userSearch = ref('')
const userResults = ref<DirectoryUser[]>([])
const suggestions = ref<SuggestedUser[]>([])
const isSearching = ref(false)
const isStartingChat = ref(false)
const showSettings = ref(false)
const typingTimeout = ref<NodeJS.Timeout | null>(null)

// --- Computed ---
const filteredChats = computed(() => {
  if (!searchQuery.value) return chatStore.sortedChats
  
  const query = searchQuery.value.toLowerCase()
  return chatStore.sortedChats.filter(chat =>
    (chat.name?.toLowerCase().includes(query) ?? false) ||
    (chat.lastMessage?.toLowerCase().includes(query) ?? false)
  )
})

const currentChat = computed(() => {
  if (!chatStore.currentChatId) return undefined
  return chatStore.chats.get(chatStore.currentChatId)
})

const openGroupCreator = () => { showGroupCreator.value = true }
const conversationResults = computed(() => {
  const term = userSearch.value.trim().toLowerCase()
  if (!term) return []
  return Array.from(chatStore.chats.values())
    .filter(chat => (chat.name || '').toLowerCase().includes(term))
    .slice(0, 8)
})
const openSettings = () => { showSettings.value = true }
const filterChats = () => { /* filtering handled reactively by `filteredChats` */ }
const isUserOnline = (chat: Chat) => chatStore.onlineUsers.has(chat.id)
const formatTime = (timestamp: number) =>
  new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

// --- Methods ---
const loadChats = async () => {
  try {
    chatStore.setLoading(true)
    const response = await $fetch<ApiResponse<Chat[]>>('/api/chat/list')
    if (response.success && response.data) {
      chatStore.addChats(response.data)
      void prefetchMessages()
    }
  } catch (error) {
    console.error('Failed to load chats:', error)
    chatStore.setError('Failed to load chats')
  } finally {
    chatStore.setLoading(false)
  }
}

/** Loads the newest page of the top chats in the background so they open instantly. */
const prefetchMessages = async () => {
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return
  for (const chat of chatStore.sortedChats.slice(0, 6)) {
    if (chatStore.messages.has(chat.id)) continue
    try {
      const response = await $fetch<ApiResponse<ChatMessage[]>>(`/api/chat/${chat.id}/messages`)
      if (response.success && response.data && !chatStore.messages.has(chat.id)) chatStore.addMessages(chat.id, response.data)
    } catch { return }
  }
}

const onMembershipChanged = (change: { chatId: string, pinned?: boolean }) => {
  const chat = chatStore.chats.get(change.chatId)
  if (chat && typeof change.pinned === 'boolean') chatStore.chats.set(change.chatId, { ...chat, isPinned: change.pinned })
  loadChats()
}

/** Re-reads a room's history from the server (after clearing, for example). */
const reloadMessages = async (chatId: string) => {
  try {
    const response = await $fetch<ApiResponse<ChatMessage[]>>(`/api/chat/${chatId}/messages`)
    if (response.success && response.data) chatStore.addMessages(chatId, response.data)
  } catch (error) {
    console.error('Failed to reload messages:', error)
  }
}

const handleBlocked = async () => {
  chatStore.setCurrentChat(null)
  await loadChats()
}

const closeChat = () => {
  if (chatStore.currentChatId) leaveChat(chatStore.currentChatId)
  chatStore.setCurrentChat(null)
}

const selectChat = async (chatId: string) => {
  const previous = chatStore.currentChatId
  if (previous && previous !== chatId) leaveChat(previous)
  chatStore.setCurrentChat(chatId)
  joinChat(chatId)
  try {
    const response = await $fetch<ApiResponse<ChatMessage[]>>(`/api/chat/${chatId}/messages`)
    if (response.success && response.data) chatStore.addMessages(chatId, response.data)
    // Opening a chat is what marks it read, which also implies delivered.
    markDelivered(chatId)
    markRead(chatId)
    chatStore.unreadCounts.set(chatId, 0)
    setTimeout(() => void refreshUnread(), 1500)
  } catch (error) {
    console.error('Failed to load messages:', error)
    // Cached history is already on screen; only report when there is nothing to show.
    if (!chatStore.messages.get(chatId)?.length) chatStore.setError('Failed to load messages')
  }
}

/**
 * Accepts either a plain string or the payload object emitted by ChatSession.
 * The bubble is rendered immediately as `sending` and reconciled with the
 * server's acknowledgement (or marked `failed`).
 */
const sendMessage = async (payload: string | SendMessagePayload) => {
  const chatId = chatStore.currentChatId
  const object = typeof payload === 'string' ? { content: payload } : payload
  const content = (object?.content ?? '').trim()
  const attachments = object?.attachments ?? []
  const viewOnce = object?.viewOnce
  if (!chatId || (!content && !attachments.length && !viewOnce)) return
  // View Once media is uploaded into one chat's folder; never deliver it to a different chat.
  if (viewOnce && object?.chatId && object.chatId !== chatId) return

  const messageType = viewOnce?.kind ?? object?.messageType ?? (attachments.length ? 'file' : 'text')
  const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  chatStore.addMessage({
    id: tempId,
    chatId,
    senderId: currentUserId.value ?? '',
    senderName: 'You',
    content,
    attachments,
    e2eeFiles: object?.e2eeFiles,
    replyTo: object?.replyTo,
    timestamp: Date.now(),
    messageType,
    viewOnce: viewOnce ? { kind: viewOnce.kind, openedCount: 0 } : undefined,
    status: 'sending',
    tempId
  })

  sendTyping(chatId, false)

  outbox.value.push({
    chatId,
    tempId,
    payload: { content, recipientId: object?.recipientId, attachments, replyToId: object?.replyTo?.id, messageType, tempId, viewOnce, e2eeFiles: object?.e2eeFiles }
  })
  saveOutbox()
  await flushOutbox()
}

// Offline-safe FIFO outbox: one message at a time, next only after the server acks.
interface OutboxItem { chatId: string, tempId: string, payload: Parameters<typeof emitMessage>[1] & { e2eeFiles?: E2eeFile[] } }
const OUTBOX_KEY = 'viorp-chat-outbox'
const outbox = ref<OutboxItem[]>([])
let flushing = false
const saveOutbox = () => {
  try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(outbox.value)) } catch { /* storage full or disabled */ }
}
const isNetworkFailure = (error?: string) => !navigator.onLine || error === 'Timed out' || error === 'No acknowledgement'
// Direct and group chats: text and files are end-to-end encrypted when every member has an encryption device; the outbox
// holds the plain text only on this device. A network error while encrypting retries; it never sends plain text.
/** Who a chat's messages are encrypted for: the contact of a direct chat or every member of a group (Pages excluded). */
const e2eeMembers = (chat?: Chat): string[] | null => {
  if (!chat || chat.pageId) return null
  if (chat.isGroup || chat.type === 'group') {
    const ids = (chat.members ?? []).map(m => m.userId).filter(Boolean)
    return ids.length && ids.length <= 100 ? ids : null
  }
  return chat.userId ? [chat.userId] : null
}
const seal = async (item: OutboxItem): Promise<OutboxItem['payload'] | null> => {
  const p = item.payload
  const chat = chatStore.chats.get(item.chatId)
  const uid = currentUserId.value
  const members = e2eeMembers(chat)
  if (p.e2ee || p.viewOnce || !uid || !members) return p
  if (p.e2eeFiles?.length) {
    try {
      const sealed = await e2eeEncrypt(uid, item.chatId, members, { msgtype: 'm.file', body: p.content, files: p.e2eeFiles })
      // File keys never leave the device in the clear: without encryption the files simply can't be opened.
      const { e2eeFiles: _keys, ...rest } = p
      return sealed ? { ...rest, content: '', e2ee: sealed } : rest
    } catch {
      return null
    }
  }
  if (!p.content || p.attachments?.length) return p
  try {
    const sealed = await e2eeEncrypt(uid, item.chatId, members, { msgtype: 'm.text', body: p.content })
    return sealed ? { ...p, content: '', e2ee: sealed } : p
  } catch {
    return null
  }
}
const flushOutbox = async () => {
  if (flushing) return
  flushing = true
  try {
    while (outbox.value.length && navigator.onLine) {
      const item = outbox.value[0]!
      const sealed = await seal(item)
      if (!sealed) {
        setTimeout(() => { void flushOutbox() }, 5000)
        break
      }
      if (sealed !== item.payload) {
        item.payload = sealed
        saveOutbox()
      }
      const { e2eeFiles: _keys, ...wire } = item.payload
      const ack = await emitMessage(item.chatId, wire)
      if (!ack.success && isNetworkFailure(ack.error)) {
        setTimeout(() => { void flushOutbox() }, 5000)
        break
      }
      outbox.value.shift()
      saveOutbox()
      if (!ack.success) {
        chatStore.updateMessage(item.chatId, item.tempId, { status: 'failed' })
        chatStore.setError(ack.error || 'Failed to send message')
      }
    }
  } finally {
    flushing = false
  }
}
const onBackOnline = () => { void flushOutbox() }
onMounted(() => {
  if (!chatStore.chatList.length) void chatStore.restoreChatState()
  try {
    const stored = JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]') as OutboxItem[]
    if (Array.isArray(stored) && stored.length) outbox.value = [...stored, ...outbox.value]
  } catch { /* corrupt entry */ }
  window.addEventListener('online', onBackOnline)
  window.addEventListener('viorp:refresh', onAppRefresh)
  void flushOutbox()
})
// Pull-to-refresh with a conversation open keeps it mounted, so reload the chat list in place.
const onAppRefresh = (e: Event) => { if (!(e as CustomEvent<{ remount?: boolean }>).detail?.remount) void loadChats() }
onUnmounted(() => {
  window.removeEventListener('online', onBackOnline)
  window.removeEventListener('viorp:refresh', onAppRefresh)
})

const editMessage = async (messageId: string, content: string) => {
  if (!chatStore.currentChatId) return
  const ack = await emitEditMessage(chatStore.currentChatId, messageId, content)
  if (!ack.success) chatStore.setError(ack.error || 'Failed to edit message')
}

interface ForwardableMessage {
  content?: string
  attachments?: string[]
  messageType?: string
}

const forwarding = ref<ForwardableMessage[] | null>(null)
const forwardSearch = ref('')
const forwardError = ref('')
const forwardSent = ref(new Set<string>())
const forwardTargets = computed(() => {
  const query = forwardSearch.value.trim().toLowerCase()
  return Array.from(chatStore.chats.values())
    .filter(chat => !query || (chat.name ?? '').toLowerCase().includes(query))
    .slice(0, 50)
})

const openForward = (message: ForwardableMessage | ForwardableMessage[]) => {
  forwarding.value = Array.isArray(message) ? message : [message]
  forwardSearch.value = ''
  forwardError.value = ''
  forwardSent.value = new Set()
}

const forwardTo = async (chatId: string) => {
  const messages = forwarding.value
  if (!messages?.length) return
  forwardError.value = ''
  for (const message of messages) {
    const messageType = message.messageType === 'gift' || message.messageType === 'system' || message.messageType === 'call' ? 'text' : message.messageType
    const tempId = `fwd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const payload = await seal({ chatId, tempId, payload: {
      content: message.content ?? '',
      attachments: message.attachments ?? [],
      messageType: messageType ?? 'text',
      tempId,
      forwarded: true
    } })
    if (!payload) {
      forwardError.value = 'Could not encrypt the message. Check your connection and try again.'
      return
    }
    const ack = await emitMessage(chatId, payload)
    if (!ack.success) {
      forwardError.value = ack.error || 'Could not forward message'
      return
    }
  }
  forwardSent.value = new Set([...forwardSent.value, chatId])
}

const deleteMessage = async (messageId: string, forEveryone = true) => {
  const chatId = chatStore.currentChatId
  if (!chatId) return
  const ack = await emitDeleteMessage(chatId, messageId, forEveryone)
  if (!ack.success) {
    chatStore.setError(ack.error || 'Failed to delete message')
    return
  }
  if (!forEveryone) chatStore.removeMessage(chatId, messageId)
}

const reactToMessage = (messageId: string, emoji: string) => {
  if (!chatStore.currentChatId) return
  emitReaction(chatStore.currentChatId, messageId, emoji)
}

const translateMessage = async (messageId: string, text: string, targetLang: string) => {
  if (!chatStore.currentChatId) return
  try {
    const response = await $fetch<ApiResponse<{ translated: string }>>('/api/chat/translate', {
      method: 'POST',
      body: { text, targetLanguage: targetLang }
    })
    if (response.success && response.data) {
      chatStore.updateMessage(chatStore.currentChatId, messageId, {
        translatedText: response.data.translated,
        translatedLang: targetLang
      })
    }
  } catch (error) {
    const data = (error as { data?: { statusMessage?: string } })?.data
    chatStore.setError(data?.statusMessage || 'Failed to translate message')
  }
}

const handleTyping = (isTyping: boolean) => {
  const chatId = chatStore.currentChatId
  if (!chatId) return

  if (typingTimeout.value) clearTimeout(typingTimeout.value)
  sendTyping(chatId, isTyping)

  if (isTyping) {
    typingTimeout.value = setTimeout(() => sendTyping(chatId, false), 3000)
  }
}

const createGroup = async (groupData: { name: string; memberIds: string[]; avatar: string | null }) => {
  try {
    const response = await $fetch<ApiResponse<Chat>>('/api/chat/group', { method: 'POST', body: groupData })
    if (response.success && response.data) {
      showGroupCreator.value = false
      await loadChats()
      await selectChat(response.data.id)
    }
  } catch (error) {
    const data = (error as { data?: { statusMessage?: string } })?.data
    chatStore.setError(data?.statusMessage || 'Failed to create group')
  }
}

const openNewChat = async () => {
  showNewChat.value = true
  await Promise.all([loadNetwork(), loadSuggestions()])
}
const closeNewChat = () => {
  showNewChat.value = false
  userSearch.value = ''
  userResults.value = []
}

const loadNetwork = async (term = '') => {
  isSearching.value = true
  try {
    const response = await $fetch<ApiResponse<DirectoryUser[]>>('/api/chat/people', { query: { q: term } })
    userResults.value = response.data ?? []
  } catch {
    userResults.value = []
  } finally {
    isSearching.value = false
  }
}

const loadSuggestions = async () => {
  try {
    const response = await $fetch<ApiResponse<SuggestedUser[]>>('/api/users/suggested')
    suggestions.value = response.data ?? []
  } catch {
    suggestions.value = []
  }
}

let searchTimer: ReturnType<typeof setTimeout> | null = null
const searchUsers = () => {
  if (searchTimer) clearTimeout(searchTimer)
  const term = userSearch.value.trim()
  if (term.length > 0 && term.length < 2) return
  searchTimer = setTimeout(() => loadNetwork(term), 250)
}

const startDirectChat = async (userId: string) => {
  isStartingChat.value = true
  try {
    const response = await $fetch<ApiResponse<{ id: string }>>('/api/chat/direct', {
      method: 'POST',
      body: { userId }
    })
    const chatId = response.data?.id
    if (!chatId) throw new Error('No chat returned')
    closeNewChat()
    await loadChats()
    await selectChat(chatId)
  } catch (error) {
    console.error('Failed to start chat:', error)
    chatStore.setError('Failed to start chat')
  } finally {
    isStartingChat.value = false
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** `/chat?user=<uuid>` (from PALs, contacts, profiles, search) opens that direct chat. */
const openChatFromRoute = async () => {
  const room = typeof route.query.room === 'string' ? route.query.room.trim() : ''
  if (UUID_RE.test(room)) {
    if (!chatStore.chats.get(room)) await loadChats()
    await selectChat(room)
    const { room: _room, ...rest } = route.query
    await router.replace({ query: rest })
    return
  }
  const target = typeof route.query.user === 'string' ? route.query.user.trim() : ''
  if (!UUID_RE.test(target) || target === currentUserId.value || isStartingChat.value) return
  await startDirectChat(target)
  const { user: _user, ...rest } = route.query
  await router.replace({ query: rest })
}

// --- Lifecycle ---
onMounted(async () => {
  await initialize()
  if (currentUserId.value) void startE2ee(currentUserId.value)

  onMessage((message) => {
    const own = message.senderId === currentUserId.value
    const chat = chatStore.chats.get(message.chatId)

    chatStore.addMessage({
      id: message.id,
      tempId: message.tempId,
      chatId: message.chatId,
      senderId: message.senderId,
      senderName: own ? 'You' : message.senderName || chat?.name || 'unknown',
      senderAvatar: message.senderAvatar,
      senderPageId: message.senderPageId,
      content: message.content,
      e2ee: message.e2ee,
      attachments: message.attachments ?? [],
      messageType: (message.messageType ?? 'text') as ChatMessage['messageType'],
      gift: message.gift,
      forwarded: message.forwarded,
      viewOnce: message.viewOnce,
      replyTo: message.replyTo ? { ...message.replyTo, content: message.replyTo.content ?? '' } : undefined,
      timestamp: new Date(message.timestamp).getTime(),
      status: own ? 'sent' : undefined
    })

    if (chat) {
      chatStore.addChat({
        ...chat,
        lastMessage: message.content || (message.e2ee ? 'Encrypted message' : message.viewOnce ? (message.viewOnce.kind === 'video' ? 'View once video' : 'View once photo') : message.messageType === 'audio' ? 'Voice message' : 'Attachment'),
        lastMessageTime: new Date(message.timestamp).getTime()
      })
    } else {
      void loadChats()
    }

    if (own) return

    // Received while the chat is open counts as read; otherwise only delivered.
    markDelivered(message.chatId)
    if (chatStore.currentChatId === message.chatId) markRead(message.chatId)
    else chatStore.unreadCounts.set(message.chatId, (chatStore.unreadCounts.get(message.chatId) ?? 0) + 1)
  })

  onTyping((event, isTyping) => {
    if (event.userId === currentUserId.value) return
    chatStore.setTyping(event.chatId, event.userId, event.username || 'Someone', isTyping)
  })

  onRecording((event, isRecording) => {
    if (event.userId === currentUserId.value) return
    chatStore.setTyping(event.chatId, event.userId, event.username || 'Someone', isRecording, 'recording')
  })

  onViewOnceOpened((event) => {
    const message = chatStore.messages.get(event.chatId)?.find(item => item.id === event.messageId)
    if (!message?.viewOnce) return
    chatStore.updateMessage(event.chatId, event.messageId, {
      viewOnce: {
        ...message.viewOnce,
        openedCount: (message.viewOnce.openedCount ?? 0) + 1,
        openedByMe: message.viewOnce.openedByMe || event.userId === currentUserId.value
      }
    })
  })

  onDisappearing((event) => {
    const chat = chatStore.chats.get(event.chatId)
    if (chat) chatStore.addChat({ ...chat, disappearingSeconds: event.seconds })
  })

  onEdited((event) => {
    chatStore.updateMessage(event.chatId, event.messageId, {
      content: event.content,
      editedAt: event.editedAt,
      isEdited: true
    })
  })

  onDeleted((event) => {
    if (event.forEveryone === false) {
      chatStore.removeMessage(event.chatId, event.messageId)
      return
    }
    chatStore.updateMessage(event.chatId, event.messageId, {
      content: '',
      attachments: [],
      deleted: true,
      isDeleted: true,
      e2eeFiles: []
    })
    for (const message of chatStore.messages.get(event.chatId) ?? []) {
      if (message.replyTo?.id === event.messageId) {
        chatStore.updateMessage(event.chatId, message.id, {
          replyTo: { ...message.replyTo, content: '', deleted: true }
        })
      }
    }
  })

  onReaction((event) => {
    const message = chatStore.messages.get(event.chatId)?.find(item => item.id === event.messageId)
    if (!message) return

    const reactions = [...(message.reactions ?? [])]
    const mine = event.userId === currentUserId.value
    const index = reactions.findIndex(item => item.emoji === event.emoji)
    const existing = index >= 0 ? reactions[index] : undefined

    if (event.removed) {
      if (!existing) return
      const count = existing.count - 1
      if (count <= 0) reactions.splice(index, 1)
      else reactions[index] = { ...existing, count, reacted: mine ? false : existing.reacted }
    } else if (existing) {
      reactions[index] = {
        ...existing,
        count: existing.count + 1,
        reacted: existing.reacted || mine
      }
    } else {
      reactions.push({ emoji: event.emoji, count: 1, reacted: mine })
    }

    chatStore.updateMessage(event.chatId, event.messageId, { reactions })
  })

  onReceipt((receipt, kind) => {
    if (receipt.userId === currentUserId.value) return
    chatStore.applyReceipt(receipt.chatId, receipt.at, kind, currentUserId.value ?? '')
  })

  await loadChats()
  await openChatFromRoute()
})

watch(() => [route.query.user, route.query.room], () => { void openChatFromRoute() })

onUnmounted(() => {
  dispose()
  closeChat()
})
</script>

<style scoped>
.new-chat-overlay {
  position: fixed; inset: 0; background: rgba(2, 6, 23, .7);
  display: flex; align-items: flex-end; justify-content: center; z-index: 1200;
}
.new-chat-modal {
  width: 100%; max-height: 92dvh; display: flex; flex-direction: column; gap: .6rem;
  background: var(--color-bg-secondary, #0f172a); color: var(--color-text-primary, #e2e8f0);
  border-radius: 16px 16px 0 0; padding: .75rem .75rem calc(.75rem + env(safe-area-inset-bottom, 0px));
}
@media (min-width: 640px) {
  .new-chat-overlay { align-items: center; }
  .new-chat-modal { width: min(460px, 94vw); max-height: 80vh; border-radius: 16px; padding: 1rem; border: 1px solid #1e293b; }
}
.new-chat-header { display: flex; align-items: center; justify-content: space-between; }
.new-chat-header h3 { margin: 0; font-size: 1.05rem; font-weight: 700; }
.new-chat-option {
  display: flex; align-items: center; gap: .7rem; width: 100%; padding: .65rem .7rem; text-align: left;
  background: #1e293b; border: 1px solid #334155; border-radius: 12px; color: inherit; cursor: pointer;
}
.new-chat-option:hover { border-color: #2563eb; }
.new-chat-option-icon { width: 40px; height: 40px; flex-shrink: 0; border-radius: 999px; background: #2563eb; color: #fff; display: inline-flex; align-items: center; justify-content: center; }
.new-chat-option-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.new-chat-option-text strong { font-size: .92rem; }
.new-chat-option-text small { font-size: .75rem; color: #94a3b8; }
.new-chat-chevron { flex-shrink: 0; color: #64748b; }
.new-chat-search-wrap { display: flex; align-items: center; gap: .5rem; padding: 0 .7rem; background: #1e293b; border: 1px solid #334155; border-radius: 10px; color: #94a3b8; }
.new-chat-search { flex: 1; min-width: 0; padding: .55rem 0; background: transparent; border: 0; outline: none; color: #f8fafc; font-size: 16px; }
.new-chat-body { flex: 1; min-height: 0; overflow-y: auto; margin: 0 -.25rem; padding: 0 .25rem; }
.new-chat-section { font-size: .72rem; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: #64748b; margin: .5rem 0 .15rem; }
.new-chat-hint { color: #94a3b8; font-size: .82rem; margin: .25rem 0; }
.new-chat-suggestions { margin-top: .25rem; }
.new-chat-results { list-style: none; margin: 0; padding: 0; }
.new-chat-result {
  display: flex; align-items: center; gap: .65rem; width: 100%; min-height: 52px;
  padding: .45rem .5rem; background: none; border: 0; border-radius: 10px; cursor: pointer; text-align: left; color: inherit;
}
.new-chat-result:hover { background: #1e293b; }
.new-chat-avatar { width: 40px; height: 40px; flex-shrink: 0; border-radius: 50%; object-fit: cover; background: #334155; }
.new-chat-text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.new-chat-name { font-size: .9rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.new-chat-username { color: #94a3b8; font-size: .75rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.chat-layout {
  display: flex;
  flex-direction: column;
  flex: 1;
  height: 100%;
  min-height: 0;
  background: var(--color-bg-primary, #0f172a);
  color: var(--color-text-primary, #e2e8f0);
}

.connection-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  background: #fff3cd;
  color: #856404;
  font-size: 14px;
}

.chat-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px;
  background: var(--color-bg-secondary, #1e293b);
  border-bottom: 1px solid var(--color-border, #334155);
  color: var(--color-text-primary, #e2e8f0);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.header-left h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
}

.online-count {
  font-size: 12px;
  color: var(--color-text-muted, #94a3b8);
}

.header-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.balance-display {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  background: var(--color-bg-tertiary, #334155);
  border-radius: 20px;
  font-size: 14px;
  font-weight: 600;
  color: #ff6b6b;
}

.btn-icon {
  width: 40px;
  height: 40px;
  border: none;
  background: var(--color-bg-tertiary, #334155);
  border-radius: 50%;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.2s;
  color: var(--color-text-primary, #e2e8f0);
}

.btn-icon:hover {
  background: var(--color-border, #475569);
}

.chat-content {
  display: flex;
  flex: 1;
  overflow: hidden;
}

.chat-sidebar {
  width: 320px;
  background: var(--color-bg-secondary, #1e293b);
  border-right: 1px solid var(--color-border, #334155);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: var(--color-text-primary, #e2e8f0);
}

.search-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--color-border, #334155);
}

.search-bar input {
  flex: 1;
  border: none;
  outline: none;
  font-size: 14px;
}

.chat-list {
  flex: 1;
  overflow-y: auto;
}

.empty-state {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: var(--color-text-muted, #94a3b8);
  text-align: center;
  padding: 20px;
}

.chat-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  cursor: pointer;
  transition: background 0.2s;
  border-bottom: 1px solid var(--color-border, #334155);
}

.chat-item:hover {
  background: rgba(255, 255, 255, 0.04);
}

.chat-item.active {
  background: rgba(59, 130, 246, 0.18);
}

.chat-avatar {
  position: relative;
  width: 48px;
  height: 48px;
  flex-shrink: 0;
}

.chat-avatar img {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}

.online-indicator {
  position: absolute;
  bottom: 0;
  right: 0;
  width: 12px;
  height: 12px;
  background: #4caf50;
  border: 2px solid var(--color-bg-secondary, #1e293b);
  border-radius: 50%;
}

.chat-info {
  flex: 1;
  min-width: 0;
}

.chat-header-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}

.chat-header-row h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--color-text-primary, #e2e8f0);
}

.time {
  font-size: 12px;
  color: var(--color-text-muted, #94a3b8);
  flex-shrink: 0;
  margin-left: 8px;
}

.last-message {
  margin: 0;
  font-size: 13px;
  color: var(--color-text-secondary, #cbd5e1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.unread-badge {
  width: 24px;
  height: 24px;
  background: #2196f3;
  color: white;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 600;
  flex-shrink: 0;
}

.chat-session {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.empty-chat {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  color: var(--color-text-muted, #94a3b8);
  text-align: center;
}

.empty-chat h2 {
  margin: 16px 0 8px;
  font-size: 18px;
}

.empty-chat p {
  margin: 0;
  font-size: 14px;
}

@media (max-width: 768px) {
  .chat-header { padding: 10px 12px; }
  .header-left h1 { font-size: 20px; }
  .header-right { gap: 8px; }
  .chat-sidebar { width: 100%; border-right: 0; }
  .chat-layout.in-chat .chat-header { display: none; }
  .chat-content.has-active .chat-sidebar { display: none; }
  .chat-content:not(.has-active) .chat-session { display: none; }
}
.new-group-entry { display: flex; align-items: center; gap: 12px; width: 100%; background: none; border: none; color: inherit; padding: 10px 4px; cursor: pointer; font-weight: 600; font-size: 0.95rem; text-align: left; }
.new-group-icon { width: 40px; height: 40px; border-radius: 999px; background: #16a34a; color: #fff; display: flex; align-items: center; justify-content: center; }
.chat-avatar.status-ring { border-radius: 50%; padding: 2px; background: conic-gradient(#3b82f6, #1d4ed8, #3b82f6); }
</style>
