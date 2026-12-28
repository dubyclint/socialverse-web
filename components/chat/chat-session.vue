<!-- CORRECTED FILE: components/chat/chat-session.vue -->
<!-- All imports fixed: ~ changed to @, kebab-case component names -->

<template>
  <div
    class="chat-session"
    :style="themeStyle"
    data-no-ptr
    data-keep-mounted
  >
    <Teleport to="body">
      <div
        v-if="restrictOpen"
        class="restrict-backdrop"
        @click.self="restrictOpen = false"
      >
        <form
          class="restrict-sheet"
          @submit.prevent="saveRestrict()"
        >
          <h3>Restrict {{ chat.name }}</h3>
          <p class="restrict-hint">
            They won't know. Blocked messages and calls fail on their side until the time ends.
          </p>
          <label class="restrict-row"><input
            v-model="restrictForm.messages"
            type="checkbox"
          > Messages</label>
          <label class="restrict-row"><input
            v-model="restrictForm.voice"
            type="checkbox"
          > Voice calls</label>
          <label class="restrict-row"><input
            v-model="restrictForm.video"
            type="checkbox"
          > Video calls</label>
          <select
            v-model.number="restrictForm.minutes"
            class="restrict-select"
            aria-label="For how long"
          >
            <option
              v-for="d in RESTRICT_DURATIONS"
              :key="d.minutes"
              :value="d.minutes"
            >
              {{ d.label }}
            </option>
          </select>
          <p
            v-if="activeRestriction"
            class="restrict-hint"
          >
            Active until {{ new Date(activeRestriction.until).toLocaleString() }}
          </p>
          <p
            v-if="restrictError"
            class="restrict-error"
          >
            {{ restrictError }}
          </p>
          <div class="restrict-actions">
            <button
              v-if="activeRestriction"
              type="button"
              class="restrict-btn ghost"
              :disabled="restrictBusy"
              @click="liftRestrict"
            >
              Lift restriction
            </button>
            <button
              type="submit"
              class="restrict-btn"
              :disabled="restrictBusy || !(restrictForm.messages || restrictForm.voice || restrictForm.video)"
            >
              Save
            </button>
          </div>
        </form>
      </div>
      <div
        v-if="disappearingOpen"
        class="restrict-backdrop"
        @click.self="disappearingOpen = false"
      >
        <div class="restrict-sheet">
          <h3>{{ $t('chat.disappearingTitle', 'Disappearing messages') }}</h3>
          <p class="restrict-hint">
            {{ $t('chat.disappearingHint', 'Applies to new messages in this chat only. Everyone in the chat sees the change.') }}
          </p>
          <label
            v-for="o in DISAPPEARING_CHOICES"
            :key="o.seconds"
            class="restrict-row"
          >
            <input
              type="radio"
              name="disappearing"
              :checked="(chat.disappearingSeconds || 0) === o.seconds"
              :disabled="disappearingBusy"
              @change="setDisappearing(o.seconds)"
            >
            {{ o.label }}
          </label>
          <p
            v-if="disappearingError"
            class="restrict-error"
          >
            {{ disappearingError }}
          </p>
        </div>
      </div>
      <ViewOnceViewer
        v-if="viewOnceMessage"
        :message-id="viewOnceMessage.id"
        :watermark="currentUser?.username ? '@' + currentUser.username : ''"
        @close="onViewOnceClosed"
      />
    </Teleport>

    <!-- Chat Header -->
    <div class="session-header">
      <div
        v-if="selectionMode"
        class="selection-bar"
      >
        <button
          class="header-btn"
          title="Cancel selection"
          @click="clearSelection"
        >
          <icon name="x" />
        </button>
        <span class="selection-count">{{ selectedMessages.length }} selected</span>
        <div class="selection-actions">
          <button
            v-if="singleSelected && !isGone(singleSelected)"
            class="sel-btn"
            title="Reply"
            aria-label="Reply"
            @click="replySelected"
          >
            <icon
              name="corner-up-left"
              size="18"
            />
          </button>
          <button
            v-if="copyableSelected.length"
            class="sel-btn"
            :title="selectionCopied ? 'Copied' : 'Copy'"
            aria-label="Copy"
            @click="copySelected"
          >
            <icon
              :name="selectionCopied ? 'check' : 'copy'"
              size="18"
            />
          </button>
          <button
            v-if="forwardableSelected.length"
            class="sel-btn"
            title="Forward"
            aria-label="Forward"
            @click="forwardSelected"
          >
            <icon
              name="forward"
              size="18"
            />
          </button>
          <button
            v-if="singleSelected && !isGone(singleSelected) && singleSelected.content"
            class="sel-btn"
            title="Translate"
            aria-label="Translate"
            @click="translateSelected"
          >
            <icon
              name="globe"
              size="18"
            />
          </button>
          <button
            v-if="canEditSelected"
            class="sel-btn"
            title="Edit"
            aria-label="Edit"
            @click="editSelected"
          >
            <icon
              name="edit-2"
              size="18"
            />
          </button>
          <button
            class="sel-btn danger"
            title="Delete"
            aria-label="Delete"
            @click="askDelete([...selectedIds])"
          >
            <icon
              name="trash-2"
              size="18"
            />
          </button>
        </div>
      </div>
      <div class="header-left">
        <button
          v-if="isMobile"
          class="back-btn"
          @click="$emit('back')"
        >
          <icon name="arrow-left" />
        </button>
        
        <div
          class="chat-avatar"
          title="Tap for profile, double-tap for photo"
          @click="avatarTap"
          @dblclick="avatarDoubleTap"
        >
          <img 
            v-if="chat.type === 'direct'"
            :src="chat.avatar || '/default-avatar.svg'" 
            :alt="chat.name"
          >
          <PresenceDot
            v-if="chat.type === 'direct'"
            :user-id="chat.userId"
            :size="10"
          />
          <img
            v-else-if="chat.avatar"
            :src="chat.avatar"
            :alt="chat.name"
          >
          <div
            v-else
            class="group-avatar"
          >
            <icon name="users" />
          </div>
          
          <div 
            v-if="chat.type === 'direct' && chat.isOnline" 
            class="online-indicator"
          />
        </div>
        
        <div class="chat-info">
          <div class="chat-name">
            {{ chat.name }}
            <VerifiedBadge
              v-if="chat.isVerified"
              :type="chat.verifiedType"
              :size="16"
            />
          </div>
          <div class="chat-status">
            <span
              v-if="typingUsers.length > 0"
              class="typing-text"
            >
              {{ getTypingText(typingUsers) }}
            </span>
            <span v-else-if="chat.type === 'direct'">
              {{ chat.isOnline ? 'Online' : `Last seen ${formatLastSeen(chat.lastSeen)}` }}
            </span>
            <span v-else>
              {{ chat.participantCount }} participants
            </span>
          </div>
        </div>
      </div>
      
      <div class="header-right">
        <button
          v-if="(chat.type === 'direct' && chat.userId) || (chat.type === 'group' && chat.members?.length)"
          class="header-btn"
          title="Send a gift"
          @click="showGiftSheet = true"
        >
          <icon name="gift" />
        </button>
        <button
          v-if="chat.type !== 'group' && chat.userId"
          class="header-btn"
          title="Video call"
          @click="startVideoCall"
        >
          <icon name="video" />
        </button>
        <button
          v-if="chat.type !== 'group' && chat.userId"
          class="header-btn"
          title="Voice call"
          @click="startVoiceCall"
        >
          <icon name="phone" />
        </button>
        <div
          ref="moreMenu"
          class="more-menu"
        >
          <button
            class="header-btn"
            @click="toggleMoreMenu"
          >
            <icon name="more-vertical" />
          </button>
          
          <div
            v-if="showMoreMenu"
            class="dropdown-menu"
          >
            <button
              class="menu-item"
              @click="viewProfile"
            >
              <icon name="user" />
              {{ chat.type === 'direct' ? 'View Contact' : 'Group Info' }}
            </button>
            <button
              class="menu-item"
              @click="viewSharedMedia"
            >
              <icon name="image" />
              Media, Links, Docs
            </button>
            <button
              class="menu-item"
              @click="openAppearance"
            >
              <icon name="palette" />
              Theme &amp; background
            </button>
            <button
              class="menu-item"
              @click="togglePin"
            >
              <icon name="pin" />
              {{ chat.isPinned ? 'Unpin chat' : 'Pin chat' }}
            </button>
            <button
              class="menu-item"
              @click="openDisappearing"
            >
              <icon name="clock" />
              {{ $t('chat.disappearingTitle', 'Disappearing messages') }}: {{ disappearingLabel }}
            </button>
            <button
              class="menu-item"
              @click="toggleMute"
            >
              <icon :name="chat.isMuted ? 'volume-2' : 'volume-x'" />
              {{ chat.isMuted ? 'Unmute' : 'Mute' }}
            </button>
            <button
              v-if="chat.type === 'direct'"
              class="menu-item danger"
              @click="blockUser"
            >
              <icon name="user-x" />
              Block User
            </button>
            <button
              v-if="chat.type === 'direct' && chat.userId"
              class="menu-item"
              @click="openRestrict"
            >
              <icon name="clock" />
              {{ activeRestriction ? 'Edit restriction' : 'Restrict messages & calls' }}
            </button>
            <button
              class="menu-item danger"
              @click="clearChat"
            >
              <icon name="trash-2" />
              Clear Chat
            </button>
          </div>
        </div>
      </div>
    </div>

    <div
      v-if="pendingDelete"
      class="delete-overlay"
      @click.self="pendingDelete = null"
    >
      <div
        class="delete-dialog"
        role="dialog"
        aria-modal="true"
      >
        <p class="delete-title">
          Delete {{ pendingDelete.length === 1 ? 'message' : `${pendingDelete.length} messages` }}?
        </p>
        <button
          v-if="canDeleteForEveryone"
          class="dlg-btn danger"
          @click="confirmDelete(true)"
        >
          Delete for everyone
        </button>
        <button
          class="dlg-btn danger-soft"
          @click="confirmDelete(false)"
        >
          Delete for me
        </button>
        <button
          class="dlg-btn"
          @click="pendingDelete = null"
        >
          Cancel
        </button>
      </div>
    </div>

    <!-- Messages Container -->
    <div
      ref="messagesContainer"
      class="messages-container"
      :style="wallpaperStyle"
    >
      <div class="messages-list">
        <!-- Date separator -->
        <div 
          v-for="(group, date) in groupedMessages" 
          :key="date"
          class="message-group"
        >
          <div class="date-separator">
            <span>{{ formatDate(date) }}</span>
          </div>
          
          <!-- Messages for this date -->
          <div 
            v-for="message in group" 
            :key="message.id"
            class="message-wrapper"
            :class="{ 
              'own-message': message.senderId === currentUser?.id,
              'system-message': message.messageType === 'system',
              'selecting': selectionMode,
              'is-selected': selectedIds.has(message.id)
            }"
            @click="selectionMode && message.id && toggleSelect(message.id)"
          >
            <span
              v-if="selectionMode"
              class="select-check"
              :class="{ on: selectedIds.has(message.id) }"
              aria-hidden="true"
            >✓</span>
            <message-bubble
              :message="message"
              :chat-id="chat.id"
              :is-own="message.senderId === currentUser?.id"
              :show-avatar="shouldShowAvatar(message, group)"
              :show-sender-name="shouldShowName(message, group)"
              :selection-mode="selectionMode"
              @edit="editMessage"
              @select="toggleSelect"
              @delete="id => askDelete([id])"
              @reply="replyToMessage"
              @forward="message => emit('forwardMessage', message)"
              @react="reactToMessage"
              @open-view-once="m => (viewOnceMessage = m)"
            />
          </div>
        </div>
        
        <div
          v-if="typingUsers.length > 0"
          class="typing-bubble-row"
        >
          <div class="typing-bubble">
            <span class="dot" /><span class="dot" /><span class="dot" />
          </div>
          <span class="typing-bubble-text">{{ getTypingText(typingUsers) }}</span>
        </div>

        <!-- Loading indicator -->
        <div
          v-if="isLoading"
          class="loading-messages"
        >
          <div class="loading-spinner" />
          <span>Loading messages...</span>
        </div>
        
        <!-- No messages -->
        <div
          v-if="!isLoading && messages.length === 0"
          class="no-messages"
        >
          <icon name="message-circle" />
          <p>No messages yet</p>
          <p>Send a message to start the conversation</p>
        </div>
      </div>
    </div>

    <!-- Message Input -->
    <div class="message-input-container">
      <!-- Reply preview -->
      <div
        v-if="replyingTo"
        class="reply-preview"
      >
        <div class="reply-content">
          <div class="reply-header">
            <icon name="corner-up-left" />
            <span>Replying to {{ replyingTo.senderName }}</span>
          </div>
          <div class="reply-message">
            {{ getMessagePreview(replyingTo) }}
          </div>
        </div>
        <button
          class="cancel-reply"
          @click="cancelReply"
        >
          <icon name="x" />
        </button>
      </div>
      
      <!-- Editing preview -->
      <div
        v-if="editingMessage"
        class="edit-preview"
      >
        <div class="edit-content">
          <div class="edit-header">
            <icon name="edit-3" />
            <span>Edit message</span>
          </div>
        </div>
        <button
          class="cancel-edit"
          @click="cancelEdit"
        >
          <icon name="x" />
        </button>
      </div>
      
      <!-- Pending attachments -->
      <div
        v-if="pendingAttachments.length || isUploading || uploadError"
        class="attachment-tray"
      >
        <span
          v-if="isUploading"
          class="attachment-chip"
        >Uploading…</span>
        <span
          v-if="uploadError"
          class="attachment-error"
        >{{ uploadError }}</span>
        <span
          v-for="(attachment, index) in pendingAttachments"
          :key="attachment.url"
          class="attachment-chip"
        >
          {{ attachment.name }}
          <button
            class="attachment-remove"
            @click="removeAttachment(index)"
          >
            <icon name="x" />
          </button>
        </span>
      </div>

      <!-- Input area: WhatsApp-style pill (emoji · text · attach · camera) + send/mic -->
      <div class="input-area">
        <div class="text-input-container">
          <button
            class="input-btn pill-btn"
            title="Emoji"
            @click="toggleEmojiPicker"
          >
            <icon name="smile" />
          </button>
          <textarea
            ref="messageInput"
            v-model="messageText"
            :placeholder="getInputPlaceholder()"
            class="message-input"
            rows="1"
            @keydown="handleKeyDown"
            @input="handleInput"
            @paste="handlePaste"
          />
          <button
            class="input-btn pill-btn"
            title="Attach a file"
            @click="toggleAttachmentMenu"
          >
            <icon name="paperclip" />
          </button>
          <button
            v-if="!messageText.trim()"
            class="input-btn pill-btn"
            title="Take a photo or video"
            @click="openCamera"
          >
            <icon name="camera" />
          </button>
        </div>

        <button 
          v-if="messageText.trim() || hasAttachment"
          class="send-btn"
          :disabled="isSending"
          @click="sendMessage"
        >
          <icon name="send" />
        </button>
        
        <button 
          v-else
          class="voice-btn"
          :title="isRecording ? 'Stop and send voice note' : 'Record voice note'"
          :class="{ 'recording': isRecording }"
          @click="isRecording ? stopVoiceRecording() : startVoiceRecording()"
        >
          <icon name="mic" />
        </button>
      </div>
      
      <!-- Voice recording indicator -->
      <div
        v-if="isRecording"
        class="voice-recording"
      >
        <div class="recording-indicator">
          <div class="recording-dot" />
          <span>Recording... {{ recordingDuration }}s</span>
        </div>
        <button
          class="cancel-recording"
          @click="cancelVoiceRecording"
        >
          <icon name="x" />
        </button>
      </div>
    </div>

    <input
      ref="cameraInput"
      type="file"
      accept="image/*,video/*"
      capture="environment"
      class="hidden-input"
      @change="handleCameraCapture"
    >

    <!-- Shared media -->
    <ChatSettings
      v-if="showAppearance"
      initial-section="bubbleTheme"
      @close="showAppearance = false"
    />

    <div
      v-if="showContactForm"
      class="contact-form-backdrop"
      @click.self="showContactForm = false"
    >
      <form
        class="contact-form"
        @submit.prevent="submitManualContact"
      >
        <h3>Share a contact</h3>
        <input
          v-model="manualContact.name"
          type="text"
          placeholder="Name"
          maxlength="80"
          required
          autocomplete="name"
        >
        <input
          v-model="manualContact.phone"
          type="tel"
          placeholder="Phone number"
          maxlength="32"
          required
          autocomplete="tel"
        >
        <div class="contact-form-actions">
          <button
            type="button"
            class="contact-cancel"
            @click="showContactForm = false"
          >
            Cancel
          </button>
          <button
            type="submit"
            class="contact-send"
            :disabled="!manualContact.name.trim() || !manualContact.phone.trim()"
          >
            Send
          </button>
        </div>
      </form>
    </div>

    <ChatGiftSheet
      v-if="showGiftSheet"
      :chat-id="chat.id"
      :recipient-id="chat.type === 'direct' ? chat.userId : undefined"
      :recipient-name="chat.type === 'direct' ? chat.name : undefined"
      :members="chat.type === 'group' ? chat.members : undefined"
      @close="showGiftSheet = false"
    />

    <div
      v-if="showSharedMedia"
      class="shared-media-overlay"
      @click.self="showSharedMedia = false"
    >
      <div class="shared-media-panel">
        <div class="shared-media-header">
          <h3>Media, links and docs</h3>
          <button
            class="header-btn"
            @click="showSharedMedia = false"
          >
            <icon name="x" />
          </button>
        </div>
        <p
          v-if="!sharedMedia.length"
          class="shared-media-empty"
        >
          Nothing shared in this chat yet
        </p>
        <div
          v-else
          class="shared-media-grid"
        >
          <a
            v-for="item in sharedMedia"
            :key="`${item.messageId}-${item.url}`"
            :href="item.url"
            target="_blank"
            rel="noopener"
            class="shared-media-item"
            @click="item.messageType === 'image' && ($event.preventDefault(), headerPhoto = item.url)"
          >
            <img
              v-if="item.messageType === 'image'"
              :src="item.url"
              alt=""
            >
            <video
              v-else-if="item.messageType === 'video'"
              :src="item.url"
            />
            <span
              v-else
              class="shared-media-file"
            ><icon name="file" /></span>
          </a>
        </div>
      </div>
    </div>

    <!-- Attachment Menu -->
    <attachment-menu
      v-if="showAttachmentMenu"
      @close="showAttachmentMenu = false"
      @select-file="handleFileSelect"
      @select-view-once="sendViewOnce"
      @select-camera="openCamera"
      @select-location="shareLocation"
      @select-contact="shareContact"
    />

    <!-- Emoji Picker -->
    <emoji-picker
      v-if="showEmojiPicker"
      @close="showEmojiPicker = false"
      @select="insertEmoji"
    />
    <MediaLightbox
      :src="headerPhoto"
      :alt="chat.name"
      @close="headerPhoto = null"
    />
  </div>
</template>

<script setup>
import { ref, reactive, computed, nextTick, onMounted, onUnmounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useNuxtApp } from '#app'
import { useSocket } from '@/composables/use-socket'
import { useUserStore } from '@/stores/user'
import { formatDistanceToNow, format, isToday, isYesterday } from 'date-fns'
import Icon from '@/components/ui/icon.vue'
import MessageBubble from './message-bubble.vue'
import AttachmentMenu from './attachment-menu.vue'
import ViewOnceViewer from './view-once-viewer.vue'
import { normalizeMediaFile } from '~/utils/media-normalize'
import { sealFile, rememberFile } from '~/utils/e2ee-file'
import EmojiPicker from './emoji-picker.vue'
import { useUserSettings } from '@/composables/use-user-settings'
import { Capacitor } from '@capacitor/core'
import { Contacts } from '@capacitor-community/contacts'
import { chatThemeStyle, chatWallpaperStyle } from '~/shared/chat-wallpapers'
import ChatSettings from './chat-settings.vue'

const { settings: userSettings, load: loadUserSettings } = useUserSettings()
const wallpaperStyle = computed(() => chatWallpaperStyle(userSettings.value.general.chatWallpaper))
const themeStyle = computed(() => chatThemeStyle(userSettings.value.general.chatTheme))
onMounted(() => { void loadUserSettings() })
import ChatGiftSheet from './chat-gift-sheet.vue'
import MediaLightbox from './media-lightbox.vue'
import PresenceDot from '~/components/presence-dot.vue'
import VerifiedBadge from '~/components/VerifiedBadge.vue'
import { withRetry } from '~/utils/retry'

// Props
const props = defineProps({
  chat: Object,
  currentUser: Object,
  messages: { type: Array, default: () => [] },
  // Typing state is owned by the layout (it is the socket listener), so it
  // arrives as a prop rather than being tracked twice.
  typingUsers: { type: Array, default: () => [] },
  isLoading: Boolean
})

// Emits
const emit = defineEmits([
  'sendMessage', 'editMessage', 'deleteMessage', 'reactMessage', 'markAsRead',
  'startCall', 'typing', 'membershipChanged', 'blocked', 'cleared', 'back', 'forwardMessage'
])

// Stores and composables
const router = useRouter()
const userStore = useUserStore()
const { socket } = useSocket()

// Reactive data
const messageText = ref('')
const replyingTo = ref(null)
const editingMessage = ref(null)
const showMoreMenu = ref(false)
const showGiftSheet = ref(false)
const showAttachmentMenu = ref(false)
const showEmojiPicker = ref(false)
const isRecording = ref(false)
const recordingDuration = ref(0)
const isSending = ref(false)
const typingTimeout = ref(null)
const pendingAttachments = ref([])
const isUploading = ref(false)
const uploadError = ref('')
const mediaRecorder = ref(null)
const recordedChunks = ref([])
const recordingTimer = ref(null)
const cameraInput = ref(null)
const showSharedMedia = ref(false)
const showAppearance = ref(false)
const showContactForm = ref(false)
const manualContact = ref({ name: '', phone: '' })
const sharedMedia = ref([])

const hasAttachment = computed(() => pendingAttachments.value.length > 0)

// Refs
const messagesContainer = ref(null)
const messageInput = ref(null)
const moreMenu = ref(null)

// Computed
const isMobile = computed(() => window.innerWidth <= 768)

const groupedMessages = computed(() => {
  const groups = {}
  
  props.messages.forEach(message => {
    const date = format(new Date(message.timestamp), 'yyyy-MM-dd')
    if (!groups[date]) {
      groups[date] = []
    }
    groups[date].push(message)
  })
  
  return groups
})

// Methods
const getInputPlaceholder = () => {
  const { $t } = useNuxtApp()
  if (editingMessage.value) return $t('chat.editMessage')
  return $t('chat.messageTo', undefined, { name: props.chat.name })
}

const activityText = (user) => (user.activity === 'recording' ? 'recording audio' : 'typing')

const getTypingText = (users) => {
  if (users.length === 1) {
    return `${users[0].username} is ${activityText(users[0])}...`
  } else if (users.length === 2) {
    return `${users[0].username} and ${users[1].username} are typing...`
  } else {
    return `${users.length} people are typing...`
  }
}

const formatLastSeen = (timestamp) => {
  if (!timestamp) return 'a while ago'
  return formatDistanceToNow(new Date(timestamp), { addSuffix: true })
}

const formatDate = (dateString) => {
  const date = new Date(dateString)
  if (isToday(date)) return 'Today'
  if (isYesterday(date)) return 'Yesterday'
  return format(date, 'MMMM d, yyyy')
}

const shouldShowAvatar = (message, group) => {
  if (props.chat.type === 'direct') return false
  if (message.messageType === 'system') return false
  
  const messageIndex = group.findIndex(m => m.id === message.id)
  const nextMessage = group[messageIndex + 1]
  
  return !nextMessage || nextMessage.senderId !== message.senderId
}

const shouldShowName = (message, group) => {
  if (props.chat.type === 'direct') return false
  if (message.messageType === 'system') return false
  if (message.senderId === props.currentUser.id) return false
  
  const messageIndex = group.findIndex(m => m.id === message.id)
  const prevMessage = group[messageIndex - 1]
  
  return !prevMessage || prevMessage.senderId !== message.senderId
}

const getMessagePreview = (message) => {
  if (!message) return ''
  
  switch (message.messageType) {
    case 'text':
      return message.content
    case 'image':
      return '📷 Photo'
    case 'video':
      return '🎥 Video'
    case 'audio':
      return '🎵 Audio'
    case 'voice_note':
      return '🎤 Voice message'
    case 'file':
      return '📎 File'
    default:
      return 'Message'
  }
}

const handleKeyDown = (event) => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()
    sendMessage()
  } else if (event.key === 'Escape') {
    cancelReply()
    cancelEdit()
  }
}

const handleInput = () => {
  // Auto-resize textarea
  const textarea = messageInput.value
  if (textarea) {
    textarea.style.height = 'auto'
    textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px'
  }
  
  // Send typing indicator
  if (messageText.value.trim()) {
    sendTypingIndicator(true)
    
    // Clear existing timeout
    if (typingTimeout.value) {
      clearTimeout(typingTimeout.value)
    }
    
    // Set timeout to stop typing indicator
    typingTimeout.value = setTimeout(() => {
      sendTypingIndicator(false)
    }, 2000)
  } else {
    sendTypingIndicator(false)
  }
}

const handlePaste = (event) => {
  const items = event.clipboardData.items
  
  for (let item of items) {
    if (item.type.indexOf('image') !== -1) {
      const file = item.getAsFile()
      handleFileSelect({ file, type: 'image' })
      event.preventDefault()
      break
    }
  }
}

const sendTypingIndicator = (isTyping) => {
  emit('typing', isTyping)
}

const sendMessage = async () => {
  if ((!messageText.value.trim() && !hasAttachment.value) || isSending.value) return
  if (pendingAttachments.value.length > 10) {
    uploadError.value = 'You can send up to 10 files at once'
    return
  }
  
  isSending.value = true
  
  try {
    const attachments = pendingAttachments.value.map(item => item.url)
    const e2eeFiles = pendingAttachments.value.filter(item => item.e2ee).map(item => item.e2ee)
    const messageData = {
      chatId: props.chat.id,
      content: messageText.value.trim(),
      messageType: attachments.length ? pendingAttachments.value[0].type : 'text',
      attachments,
      e2eeFiles: e2eeFiles.length ? e2eeFiles : undefined,
      replyTo: replyingTo.value
        ? {
            id: replyingTo.value.id,
            senderId: replyingTo.value.senderId,
            content: replyingTo.value.content
          }
        : undefined
    }

    if (editingMessage.value) {
      // Edit existing message
      await emit('editMessage', editingMessage.value.id, messageText.value.trim())
      cancelEdit()
    } else {
      // Send new message
      await emit('sendMessage', messageData)
      
      // Clear input
      messageText.value = ''
      pendingAttachments.value = []
      cancelReply()

      if (messageInput.value) messageInput.value.style.height = 'auto'
    }
    
    // Stop typing indicator
    sendTypingIndicator(false)
    
    // Scroll to bottom
    scrollToBottom()
    
  } catch (error) {
    console.error('Error sending message:', error)
  } finally {
    isSending.value = false
  }
}

const EDIT_WINDOW_MS = 10 * 60 * 1000
const editMessage = (message) => {
  if (Date.now() - new Date(message.timestamp).getTime() >= EDIT_WINDOW_MS) {
    uploadError.value = 'Messages can only be edited within 10 minutes of sending'
    return
  }
  editingMessage.value = message
  messageText.value = message.content
  messageInput.value?.focus()
}

const deleteMessage = (messageId, forEveryone = true) => {
  emit('deleteMessage', messageId, forEveryone)
}

// WhatsApp-style selection: long-press or "Select" starts it, taps add or remove messages.
const selectedIds = ref(new Set())
const selectionMode = computed(() => selectedIds.value.size > 0)
const byTime = (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
const selectedMessages = computed(() => props.messages.filter(m => selectedIds.value.has(m.id)).sort(byTime))
const isGone = m => Boolean(m?.deleted ?? m?.isDeleted)
const singleSelected = computed(() => (selectedMessages.value.length === 1 ? selectedMessages.value[0] : null))
const copyableSelected = computed(() => selectedMessages.value.filter(m => !isGone(m) && (m.content || m.attachments?.length)))
// Encrypted files can't be forwarded: their keys belong to this chat's encrypted message.
const forwardableSelected = computed(() => copyableSelected.value.filter(m => !m.gift && !m.e2eeFiles?.length && !(m.e2ee && m.attachments?.length)))
const canEditSelected = computed(() => {
  const m = singleSelected.value
  return Boolean(m && !isGone(m) && !m.gift && !m.e2ee && m.senderId === props.currentUser?.id && Date.now() - new Date(m.timestamp).getTime() < EDIT_WINDOW_MS)
})
const toggleSelect = (id) => {
  const next = new Set(selectedIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selectedIds.value = next
}
const clearSelection = () => { selectedIds.value = new Set() }
const selectionCopied = ref(false)
const copySelected = async () => {
  const text = copyableSelected.value
    .map(m => [m.content, ...(m.attachments ?? [])].filter(Boolean).join('\n'))
    .join('\n\n')
  try { await navigator.clipboard.writeText(text) } catch { /* clipboard unavailable */ }
  selectionCopied.value = true
  setTimeout(() => { selectionCopied.value = false; clearSelection() }, 700)
}
const forwardSelected = () => {
  emit('forwardMessage', forwardableSelected.value)
  clearSelection()
}
const replySelected = () => {
  replyToMessage(singleSelected.value)
  clearSelection()
}
const editSelected = () => {
  editMessage(singleSelected.value)
  clearSelection()
}
const translateRequest = useState('chat-translate-request', () => null)
const translateSelected = () => {
  translateRequest.value = singleSelected.value.id
  clearSelection()
}
const pendingDelete = ref(null)
const askDelete = (ids) => { pendingDelete.value = ids.filter(Boolean) }
const canDeleteForEveryone = computed(() => (pendingDelete.value ?? []).every((id) => {
  const m = props.messages.find(x => x.id === id)
  return m && !isGone(m) && m.senderId === props.currentUser?.id
}))
const confirmDelete = (forEveryone) => {
  for (const id of pendingDelete.value ?? []) deleteMessage(id, forEveryone)
  pendingDelete.value = null
  clearSelection()
}
const onSelectionKey = (e) => { if (e.key === 'Escape') { clearSelection(); pendingDelete.value = null } }
onMounted(() => window.addEventListener('keydown', onSelectionKey))
onUnmounted(() => window.removeEventListener('keydown', onSelectionKey))
watch(() => props.chat?.id, clearSelection)

const replyToMessage = (message) => {
  replyingTo.value = message
  messageInput.value?.focus()
}

const reactToMessage = (messageId, reaction) => {
  emit('reactMessage', messageId, reaction)
}

const cancelReply = () => {
  replyingTo.value = null
}

const cancelEdit = () => {
  editingMessage.value = null
  messageText.value = ''
  messageInput.value.style.height = 'auto'
}

const startVoiceCall = () => {
  emit('startCall', {
    targetUserId: props.chat.type === 'direct' ? props.chat.userId : null,
    chatId: props.chat.id,
    callType: 'audio'
  })
}

const startVideoCall = () => {
  emit('startCall', {
    targetUserId: props.chat.type === 'direct' ? props.chat.userId : null,
    chatId: props.chat.id,
    callType: 'video'
  })
}

let voiceEncrypt = false
let voiceChatId = ''
const startVoiceRecording = async () => {
  if (isRecording.value || mediaRecorder.value) return

  // Checked before recording, so a failed check never throws away a recorded voice note.
  try {
    voiceEncrypt = await encryptTarget()
    voiceChatId = props.chat.id
  } catch (error) {
    uploadError.value = error?.message || 'Could not check encryption'
    return
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const recorder = new MediaRecorder(stream)
    recordedChunks.value = []
    recorder.ondataavailable = (recordEvent) => {
      if (recordEvent.data.size > 0) recordedChunks.value.push(recordEvent.data)
    }
    recorder.start()
    mediaRecorder.value = recorder
  } catch (error) {
    console.error('Microphone unavailable:', error)
    uploadError.value = 'Microphone permission is required for voice notes'
    return
  }

  isRecording.value = true
  recordingDuration.value = 0
  recordingTimer.value = setInterval(() => {
    recordingDuration.value++
    if (recordingDuration.value >= 60) stopVoiceRecording()
  }, 1000)

  socket.emit('voice_message_start', { chatId: props.chat.id })
}

const releaseRecorder = () => {
  if (recordingTimer.value) clearInterval(recordingTimer.value)
  recordingTimer.value = null
  mediaRecorder.value?.stream?.getTracks().forEach(track => track.stop())
}

const stopVoiceRecording = async () => {
  if (!isRecording.value || !mediaRecorder.value) return

  isRecording.value = false
  socket.emit('voice_message_stop', { chatId: props.chat.id })

  const recorder = mediaRecorder.value
  const stopped = new Promise(resolve => { recorder.onstop = resolve })
  recorder.stop()
  await stopped
  releaseRecorder()

  const blob = new Blob(recordedChunks.value, { type: recorder.mimeType || 'audio/webm' })
  mediaRecorder.value = null
  recordedChunks.value = []
  if (!blob.size) return

  const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm'
  // The encryption decision belongs to the chat the note was recorded in.
  if (props.chat.id !== voiceChatId) {
    uploadError.value = 'You switched chats, so the voice note was not sent'
    return
  }
  const encrypt = voiceEncrypt
  const sealedVoice = encrypt ? await uploadSealed(blob, `voice-note.${ext}`, 'audio') : null
  const uploaded = encrypt ? sealedVoice?.url : await uploadBlob(blob, `voice-note-${Date.now()}.${ext}`)
  if (!uploaded) return

  await emit('sendMessage', {
    chatId: props.chat.id,
    content: '',
    messageType: 'audio',
    attachments: [uploaded],
    e2eeFiles: sealedVoice ? [sealedVoice] : undefined
  })
  scrollToBottom()
}

const cancelVoiceRecording = () => {
  if (!isRecording.value) return
  isRecording.value = false
  recordingDuration.value = 0
  mediaRecorder.value?.stop()
  mediaRecorder.value = null
  recordedChunks.value = []
  releaseRecorder()

  socket.emit('voice_message_stop', { chatId: props.chat.id })
}

const toggleMoreMenu = () => {
  showMoreMenu.value = !showMoreMenu.value
}

const toggleAttachmentMenu = () => {
  showAttachmentMenu.value = !showAttachmentMenu.value
}

const toggleEmojiPicker = () => {
  showEmojiPicker.value = !showEmojiPicker.value
}

const attachmentKind = (file) => {
  if (file.type.startsWith('image/')) return 'image'
  if (file.type.startsWith('video/')) return 'video'
  if (file.type.startsWith('audio/')) return 'audio'
  return 'file'
}

/** Uploads through the shared storage endpoint and returns the public URL. */
const uploadBlob = async (blob, filename) => {
  uploadError.value = ''
  isUploading.value = true
  try {
    const form = new FormData()
    form.append('file', blob, filename)
    form.append('bucket', 'chat-media')
    const response = await $fetch('/api/upload', { method: 'POST', body: form })
    const url = response?.url || response?.data?.url
    if (!url) throw new Error('Upload returned no url')
    return url
  } catch (error) {
    console.error('Attachment upload failed:', error)
    uploadError.value = error?.data?.statusMessage || error?.statusMessage || 'Could not upload that file'
    return null
  } finally {
    isUploading.value = false
  }
}

/** Direct and group chats whose members all have an encryption device get end-to-end encrypted files and voice notes. */
const encryptTarget = async () => {
  const c = props.chat
  const me = useSupabaseUser().value?.id
  if (!me || !c || c.pageId) return false
  const group = c.isGroup || c.type === 'group'
  const members = group ? (c.members ?? []).map(m => m.userId).filter(Boolean) : [c.userId].filter(Boolean)
  if (!members.length || members.length > 100) return false
  const { e2eeCanEncrypt } = await import('~/composables/use-e2ee')
  return await e2eeCanEncrypt(me, members)
}

/** Encrypts on this device (AES-256-GCM) and uploads only ciphertext; the key goes inside the encrypted message. */
const uploadSealed = async (blob, name, kind) => {
  let sealed
  try {
    sealed = await sealFile(blob)
  } catch {
    uploadError.value = 'Could not encrypt that file'
    return null
  }
  const url = await uploadBlob(sealed.blob, `${crypto.randomUUID()}.e2ee`)
  if (!url) return null
  rememberFile(url, blob)
  return { url, key: sealed.key, iv: sealed.iv, mime: blob.type || 'application/octet-stream', name, kind: ['image', 'video', 'audio'].includes(kind) ? kind : 'file' }
}

/** View Once goes to the private bucket via a one-time signed upload, then is sent straight away. */
const sendViewOnce = async (picked) => {
  showAttachmentMenu.value = false
  uploadError.value = ''
  isUploading.value = true
  // Pinned to the chat it was picked in: switching chats mid-upload must never send it elsewhere.
  const chatId = props.chat.id
  const stillHere = () => {
    if (props.chat.id !== chatId) throw new Error('You switched chats, so the view once media was not sent')
  }
  try {
    // HEIC/HEIF won't decode in most recipients' browsers and a failed load would burn their only view.
    const file = await normalizeMediaFile(picked).catch(() => {
      throw new Error('This photo format is not supported for view once. Choose a JPEG or PNG.')
    })
    if (/^image\/hei[cf]$/i.test(file.type)) throw new Error('This photo format is not supported for view once. Choose a JPEG or PNG.')
    stillHere()
    // A deploy restart or network blip gets two more tries, each with a fresh one-time upload slot.
    const slot = await withRetry(async () => {
      const s = await $fetch('/api/chat/view-once/upload', { method: 'POST', body: { chatId, mime: file.type, size: file.size } })
      const { error } = await useSupabaseClient().storage.from(s.bucket).uploadToSignedUrl(s.path, s.token, file, { contentType: file.type })
      if (error) throw error
      return s
    })
    stillHere()
    await emit('sendMessage', { chatId, content: '', viewOnce: { path: slot.path, kind: slot.kind } })
    scrollToBottom()
  } catch (error) {
    uploadError.value = error?.data?.statusMessage || error?.statusMessage || error?.message || 'Could not send view once media'
  } finally {
    isUploading.value = false
  }
}

const viewOnceMessage = ref(null)
const onViewOnceClosed = (opened) => {
  const m = viewOnceMessage.value
  viewOnceMessage.value = null
  if (opened && m?.viewOnce) Object.assign(m, { viewOnce: { ...m.viewOnce, openedByMe: true } })
}

const DISAPPEARING_CHOICES = [
  { seconds: 0, label: 'Off' },
  { seconds: 86_400, label: '24 hours' },
  { seconds: 604_800, label: '7 days' },
  { seconds: 5_184_000, label: '60 days' }
]
const disappearingOpen = ref(false)
const disappearingBusy = ref(false)
const disappearingError = ref('')
const disappearingLabel = computed(() => DISAPPEARING_CHOICES.find(o => o.seconds === (props.chat?.disappearingSeconds || 0))?.label ?? 'Off')
const openDisappearing = () => {
  showMoreMenu.value = false
  disappearingError.value = ''
  disappearingOpen.value = true
}
const setDisappearing = async (seconds) => {
  disappearingBusy.value = true
  disappearingError.value = ''
  try {
    await $fetch(`/api/chat/${props.chat.id}/disappearing`, { method: 'POST', body: { seconds } })
    Object.assign(props.chat, { disappearingSeconds: seconds })
    disappearingOpen.value = false
  } catch (error) {
    disappearingError.value = error?.data?.statusMessage || 'Could not change the timer'
  } finally {
    disappearingBusy.value = false
  }
}

const handleFileSelect = async (fileData) => {
  showAttachmentMenu.value = false
  const file = fileData?.file ?? fileData
  if (!file) return

  const kind = fileData?.type || attachmentKind(file)
  let encrypt
  try {
    encrypt = await encryptTarget()
  } catch (error) {
    uploadError.value = error?.message || 'Could not check encryption'
    return
  }
  if (encrypt) {
    const sealed = await uploadSealed(file, file.name || 'attachment', kind)
    if (!sealed) return
    pendingAttachments.value.push({ url: sealed.url, name: sealed.name, type: kind, e2ee: sealed })
    return
  }

  const url = await uploadBlob(file, file.name || `upload-${Date.now()}`)
  if (!url) return

  pendingAttachments.value.push({
    url,
    name: file.name || 'attachment',
    type: fileData?.type || attachmentKind(file)
  })
}

const openCamera = () => {
  showAttachmentMenu.value = false
  cameraInput.value?.click()
}

const handleCameraCapture = async (changeEvent) => {
  const file = changeEvent.target.files?.[0]
  changeEvent.target.value = ''
  if (file) await handleFileSelect({ file, type: attachmentKind(file) })
}

const removeAttachment = (index) => {
  pendingAttachments.value.splice(index, 1)
}

const shareLocation = () => {
  showAttachmentMenu.value = false
  if (!navigator.geolocation) {
    uploadError.value = 'Location is not available on this device'
    return
  }

  navigator.geolocation.getCurrentPosition(
    (position) => {
      const { latitude, longitude } = position.coords
      emit('sendMessage', {
        chatId: props.chat.id,
        content: `https://www.google.com/maps?q=${latitude},${longitude}`,
        messageType: 'text'
      })
      scrollToBottom()
    },
    () => { uploadError.value = 'Location permission denied' }
  )
}

const openAppearance = () => {
  showMoreMenu.value = false
  showAppearance.value = true
}

const sendContact = ({ name, phone }) => {
  const cleanName = String(name || '').trim().slice(0, 80)
  const cleanPhone = String(phone || '').trim().slice(0, 32)
  if (!cleanName || !cleanPhone) {
    uploadError.value = 'That contact has no phone number'
    return
  }
  emit('sendMessage', {
    chatId: props.chat.id,
    content: `👤 ${cleanName}\n📞 ${cleanPhone}`,
    messageType: 'contact'
  })
  scrollToBottom()
}

const pickNativeContact = async () => {
  const status = await Contacts.requestPermissions()
  if (status.contacts !== 'granted' && status.contacts !== 'limited') {
    throw new Error('Contacts permission denied')
  }
  const { contact } = await Contacts.pickContact({ projection: { name: true, phones: true } })
  const name = contact?.name?.display || [contact?.name?.given, contact?.name?.family].filter(Boolean).join(' ')
  const phone = contact?.phones?.find(entry => entry.number)?.number || ''
  return { name, phone }
}

const pickWebContact = async () => {
  const [picked] = await navigator.contacts.select(['name', 'tel'], { multiple: false })
  if (!picked) return null
  return { name: picked.name?.[0] || '', phone: picked.tel?.[0] || '' }
}

const shareContact = async () => {
  showAttachmentMenu.value = false
  uploadError.value = ''
  try {
    if (Capacitor.isNativePlatform()) {
      sendContact(await pickNativeContact())
      return
    }
    if ('contacts' in navigator && 'ContactsManager' in window) {
      const picked = await pickWebContact()
      if (picked) sendContact(picked)
      return
    }
  } catch (error) {
    const message = String(error?.message || error || '')
    if (/cancel/i.test(message)) return
    if (/denied|permission/i.test(message)) uploadError.value = 'Contacts permission denied. You can type the contact instead.'
  }
  manualContact.value = { name: '', phone: '' }
  showContactForm.value = true
}

const submitManualContact = () => {
  sendContact(manualContact.value)
  showContactForm.value = false
}

const insertEmoji = (emoji) => {
  const cursorPos = messageInput.value.selectionStart
  const textBefore = messageText.value.substring(0, cursorPos)
  const textAfter = messageText.value.substring(cursorPos)
  
  messageText.value = textBefore + emoji + textAfter
  
  // Set cursor position after emoji
  nextTick(() => {
    messageInput.value.setSelectionRange(cursorPos + emoji.length, cursorPos + emoji.length)
    messageInput.value.focus()
  })
  
  showEmojiPicker.value = false
}

const headerPhoto = ref(null)
let avatarTimer = null
const avatarTap = () => {
  if (avatarTimer) return
  avatarTimer = setTimeout(() => {
    avatarTimer = null
    viewProfile()
  }, 280)
}
const avatarDoubleTap = () => {
  clearTimeout(avatarTimer)
  avatarTimer = null
  if (props.chat.type === 'direct') headerPhoto.value = props.chat.avatar || '/default-avatar.svg'
}

const viewProfile = () => {
  showMoreMenu.value = false
  if (props.chat.type === 'direct' && props.chat.userId) {
    router.push(`/profile/${props.chat.userId}`)
  } else {
    router.push(`/groups/${props.chat.id}`)
  }
}

const viewSharedMedia = async () => {
  showMoreMenu.value = false
  showSharedMedia.value = true
  try {
    const response = await $fetch(`/api/chat/${props.chat.id}/media`)
    // Encrypted files are ciphertext in storage; they open only from their message.
    sharedMedia.value = (response.data ?? []).filter(item => !/\.e2ee(\?|$)/.test(item.url ?? ''))
  } catch (error) {
    console.error('Failed to load shared media:', error)
    sharedMedia.value = []
  }
}

const togglePin = async () => {
  showMoreMenu.value = false
  try {
    const response = await $fetch(`/api/chat/${props.chat.id}/membership`, { method: 'PATCH', body: { pinned: !props.chat.isPinned } })
    emit('membershipChanged', { chatId: props.chat.id, pinned: response.pinned })
  } catch (error) {
    alert(error?.data?.statusMessage || 'Could not update pin')
  }
}

const toggleMute = async () => {
  showMoreMenu.value = false
  try {
    const response = await $fetch(`/api/chat/${props.chat.id}/membership`, {
      method: 'PATCH',
      body: { muted: !props.chat.isMuted }
    })
    emit('membershipChanged', { chatId: props.chat.id, muted: response.muted })
  } catch (error) {
    console.error('Failed to update mute:', error)
  }
}

const blockUser = async () => {
  showMoreMenu.value = false
  if (props.chat.type !== 'direct' || !props.chat.userId) return
  try {
    await $fetch('/api/pals/block', {
      method: 'POST',
      body: { userId: props.chat.userId, action: 'block' }
    })
    emit('blocked', props.chat.userId)
  } catch (error) {
    console.error('Failed to block user:', error)
  }
}

// Time-limited restriction of one person's messages/calls; enforced by the server.
const RESTRICT_DURATIONS = [
  { minutes: 60, label: '1 hour' }, { minutes: 8 * 60, label: '8 hours' }, { minutes: 24 * 60, label: '24 hours' },
  { minutes: 7 * 24 * 60, label: '7 days' }, { minutes: 30 * 24 * 60, label: '30 days' }, { minutes: 365 * 24 * 60, label: '1 year' }
]
const restrictOpen = ref(false)
const restrictBusy = ref(false)
const restrictError = ref('')
const activeRestriction = ref(null)
const restrictForm = reactive({ messages: true, voice: true, video: true, minutes: 24 * 60 })
const loadRestriction = async () => {
  activeRestriction.value = null
  if (props.chat?.type !== 'direct' || !props.chat.userId) return
  try {
    const res = await $fetch('/api/chat/restrictions', { query: { userId: props.chat.userId } })
    const r = res.restrictions?.[0] ?? null
    activeRestriction.value = r
    if (r) Object.assign(restrictForm, { messages: r.block_messages, voice: r.block_voice, video: r.block_video })
  } catch { /* optional */ }
}
const openRestrict = async () => {
  showMoreMenu.value = false
  restrictError.value = ''
  restrictOpen.value = true
  await loadRestriction()
}
const saveRestrict = async (minutes = restrictForm.minutes) => {
  restrictBusy.value = true
  restrictError.value = ''
  try {
    const res = await $fetch('/api/chat/restrictions', { method: 'POST', body: { userId: props.chat.userId, minutes, messages: restrictForm.messages, voice: restrictForm.voice, video: restrictForm.video } })
    activeRestriction.value = res.restriction
    restrictOpen.value = false
  } catch (e) {
    restrictError.value = e?.data?.statusMessage || 'Could not save'
  } finally { restrictBusy.value = false }
}
const liftRestrict = () => saveRestrict(0)
watch(() => props.chat?.id, () => { activeRestriction.value = null })

const clearChat = async () => {
  showMoreMenu.value = false
  try {
    await $fetch(`/api/chat/${props.chat.id}/clear`, { method: 'POST' })
    emit('cleared', props.chat.id)
  } catch (error) {
    console.error('Failed to clear chat:', error)
  }
}

const scrollToBottom = () => {
  nextTick(() => {
    if (messagesContainer.value) {
      messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight
    }
  })
}

const handleClickOutside = (event) => {
  if (moreMenu.value && !moreMenu.value.contains(event.target)) {
    showMoreMenu.value = false
  }
}

// Lifecycle
onMounted(() => {
  document.addEventListener('click', handleClickOutside)
  scrollToBottom()
})

onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside)
  if (typingTimeout.value) {
    clearTimeout(typingTimeout.value)
  }
})

// Watch for new messages
watch(() => props.messages, () => {
  scrollToBottom()
}, { deep: true })
</script>
  
<style scoped>
.session-header { position: relative; }
.selection-bar { position: absolute; inset: 0; z-index: 6; display: flex; align-items: center; gap: 8px; padding: 0 10px; background: var(--bg-secondary, #111827); color: var(--text-primary, #f9fafb); }
.selection-count { font-weight: 600; white-space: nowrap; }
.selection-actions { display: flex; gap: 4px; margin-left: auto; min-width: 0; overflow-x: auto; scrollbar-width: none; }
.sel-btn { display: inline-flex; flex: 0 0 auto; align-items: center; justify-content: center; width: 38px; height: 38px; padding: 0; color: inherit; background: transparent; border: 0; border-radius: 50%; cursor: pointer; }
.sel-btn:hover, .sel-btn:focus-visible { background: rgba(255, 255, 255, 0.1); }
.sel-btn.danger { color: #f87171; }
.restrict-backdrop { position: fixed; inset: 0; z-index: 1300; display: flex; align-items: flex-end; justify-content: center; background: rgba(0, 0, 0, 0.55); }
.restrict-sheet { width: 100%; max-width: 420px; padding: 18px; display: flex; flex-direction: column; gap: 10px; background: #111827; color: #f9fafb; border-radius: 18px 18px 0 0; }
.restrict-sheet h3 { margin: 0; font-size: 16px; font-weight: 700; }
.restrict-hint { margin: 0; font-size: 12px; color: #9ca3af; }
.restrict-error { margin: 0; font-size: 12px; color: #f87171; }
.restrict-row { display: flex; align-items: center; gap: 10px; font-size: 14px; }
.restrict-select { padding: 10px; color: inherit; background: #0b1220; border: 1px solid #374151; border-radius: 10px; }
.restrict-actions { display: flex; justify-content: flex-end; gap: 8px; }
.restrict-btn { padding: 9px 16px; font-weight: 600; color: #fff; background: #4f46e5; border: 0; border-radius: 999px; }
.restrict-btn.ghost { color: #f87171; background: transparent; }
.restrict-btn:disabled { opacity: 0.5; }
@media (min-width: 640px) { .restrict-backdrop { align-items: center; } .restrict-sheet { border-radius: 18px; } }
.message-wrapper.selecting { position: relative; padding-left: 34px; cursor: pointer; user-select: none; }
.message-wrapper.is-selected { background: rgba(34, 197, 94, 0.16); }
.select-check { position: absolute; top: 50%; left: 8px; display: flex; align-items: center; justify-content: center; width: 20px; height: 20px; font-size: 12px; color: transparent; border: 2px solid #9ca3af; border-radius: 50%; transform: translateY(-50%); }
.select-check.on { color: #fff; background: #22c55e; border-color: #22c55e; }
.delete-overlay { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; background: rgba(0, 0, 0, 0.55); }
.delete-dialog { display: flex; flex-direction: column; gap: 8px; width: min(320px, 90vw); padding: 18px; color: var(--text-primary, #f9fafb); background: var(--bg-secondary, #1f2937); border-radius: 14px; }
.delete-title { margin: 0 0 6px; font-weight: 600; }
.dlg-btn { padding: 10px; font-size: 14px; color: inherit; text-align: left; background: transparent; border: 0; border-radius: 8px; cursor: pointer; }
.dlg-btn:hover { background: rgba(255, 255, 255, 0.06); }
.dlg-btn.danger { color: #ef4444; font-weight: 600; }
.dlg-btn.danger-soft { color: #f87171; }
.chat-session {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--color-bg-primary);
  color: var(--color-text-primary);
}

.session-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background: var(--color-bg-secondary);
  border-bottom: 1px solid var(--color-border);
  min-height: 64px;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1;
  min-width: 0;
}

.back-btn {
  background: none;
  border: none;
  padding: 8px;
  border-radius: 50%;
  cursor: pointer;
  color: var(--color-text-muted);
  transition: background-color 0.2s;
}

.back-btn:hover {
  background: var(--color-bg-tertiary);
}

.chat-avatar {
  position: relative;
  width: 40px;
  height: 40px;
  cursor: pointer;
  flex-shrink: 0;
}

.chat-avatar img {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}

.group-avatar {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: var(--color-bg-tertiary);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-text-muted);
}

.online-indicator {
  position: absolute;
  bottom: 2px;
  right: 2px;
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

.chat-name {
  display: flex;
  align-items: center;
  gap: 4px;
  font-weight: 600;
  font-size: 16px;
  color: var(--color-text-primary, #e2e8f0);
  margin-bottom: 2px;
}

.verified-icon {
  width: 14px;
  height: 14px;
  color: #1976d2;
  flex-shrink: 0;
}

.chat-status {
  font-size: 13px;
  color: var(--color-text-muted);
}

.typing-text {
  color: #1976d2;
  font-style: italic;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 4px;
}

.header-btn {
  background: none;
  border: none;
  padding: 8px;
  border-radius: 50%;
  cursor: pointer;
  color: var(--color-text-muted);
  transition: background-color 0.2s;
}

.header-btn:hover {
  background: var(--color-bg-tertiary);
}

.more-menu {
  position: relative;
}

.dropdown-menu {
  position: absolute;
  top: 100%;
  inset-inline-end: 0;
  background: var(--color-bg-secondary);
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  min-width: 200px;
  z-index: 1000;
}

.menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 12px 16px;
  border: none;
  background: none;
  text-align: left;
  cursor: pointer;
  font-size: 14px;
  transition: background-color 0.2s;
}

.menu-item:hover {
  background: var(--color-bg-tertiary);
}

.menu-item.danger {
  color: #f44336;
}

.typing-bubble-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 4px 0 8px;
}

.typing-bubble {
  display: inline-flex;
  gap: 4px;
  padding: 9px 12px;
  border-radius: 14px 14px 14px 4px;
  background: rgba(255, 255, 255, 0.08);
}

.typing-bubble .dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #9ca3af;
  animation: typingDot 1.2s infinite ease-in-out;
}

.typing-bubble .dot:nth-child(2) { animation-delay: 0.15s; }
.typing-bubble .dot:nth-child(3) { animation-delay: 0.3s; }

@keyframes typingDot {
  0%, 60%, 100% { transform: translateY(0); opacity: 0.5; }
  30% { transform: translateY(-4px); opacity: 1; }
}

.typing-bubble-text {
  font-size: 12px;
  color: #9ca3af;
  font-style: italic;
}

.messages-container {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
}

.message-group {
  margin-bottom: 24px;
}

.date-separator {
  text-align: center;
  margin: 16px 0;
}

.date-separator span {
  background: var(--color-bg-secondary);
  padding: 4px 12px;
  border-radius: 12px;
  font-size: 12px;
  color: var(--color-text-muted);
  border: 1px solid #e0e0e0;
}

.message-wrapper {
  margin-bottom: 6px;
}

.message-wrapper.own-message {
  display: flex;
  justify-content: flex-end;
}

.message-wrapper.system-message {
  display: flex;
  justify-content: center;
}

.loading-messages {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 20px;
  color: var(--color-text-muted);
}

.loading-spinner {
  width: 16px;
  height: 16px;
  border: 2px solid #e0e0e0;
  border-top: 2px solid #1976d2;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}

.no-messages {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 200px;
  color: var(--color-text-muted);
  text-align: center;
}

.no-messages svg {
  width: 48px;
  height: 48px;
  margin-bottom: 16px;
  opacity: 0.5;
}

.message-input-container {
  background: var(--color-bg-secondary);
  border-top: 1px solid var(--color-border);
  padding: 16px;
}

.reply-preview,
.edit-preview {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: var(--color-bg-tertiary);
  border-left: 3px solid #1976d2;
  padding: 8px 12px;
  margin-bottom: 8px;
  border-radius: 4px;
}

.reply-content,
.edit-content {
  flex: 1;
}

.reply-header,
.edit-header {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #1976d2;
  font-weight: 500;
  margin-bottom: 2px;
}

.reply-message {
  font-size: 13px;
  color: var(--color-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cancel-reply,
.cancel-edit {
  background: none;
  border: none;
  padding: 4px;
  cursor: pointer;
  color: var(--color-text-muted);
  border-radius: 4px;
  transition: background-color 0.2s;
}

.cancel-reply:hover,
.cancel-edit:hover {
  background: var(--color-bg-tertiary);
}

.input-area {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.input-btn {
  background: none;
  border: none;
  padding: 8px;
  border-radius: 50%;
  cursor: pointer;
  color: var(--color-text-muted);
  transition: background-color 0.2s;
  flex-shrink: 0;
}

.input-btn:hover {
  background: var(--color-bg-tertiary);
}

.text-input-container {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: flex-end;
  gap: 2px;
  background: var(--color-bg-tertiary);
  border-radius: 24px;
  padding: 4px 6px;
}
.text-input-container .pill-btn { padding: 6px; }
.text-input-container .message-input { flex: 1; min-width: 0; padding: 7px 4px; align-self: center; }

.message-input {
  width: 100%;
  border: none;
  background: none;
  outline: none;
  resize: none;
  font-size: 14px;
  line-height: 1.4;
  max-height: 120px;
  overflow-y: auto;
}

.send-btn {
  background: #1976d2;
  border: none;
  padding: 8px;
  border-radius: 50%;
  cursor: pointer;
  color: white;
  transition: background-color 0.2s;
  flex-shrink: 0;
}

.send-btn:hover:not(:disabled) {
  background: #1565c0;
}

.send-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.voice-btn {
  background: none;
  border: none;
  padding: 8px;
  border-radius: 50%;
  cursor: pointer;
  color: var(--color-text-muted);
  transition: all 0.2s;
  flex-shrink: 0;
}

.voice-btn:hover {
  background: var(--color-bg-tertiary);
}

.voice-btn.recording {
  background: #f44336;
  color: white;
  animation: pulse 1s infinite;
}

@keyframes pulse {
  0% { transform: scale(1); }
  50% { transform: scale(1.1); }
  100% { transform: scale(1); }
}

.voice-recording {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #f44336;
  color: white;
  padding: 8px 16px;
  border-radius: 20px;
  margin-top: 8px;
}

.recording-indicator {
  display: flex;
  align-items: center;
  gap: 8px;
}

.recording-dot {
  width: 8px;
  height: 8px;
  background: var(--color-bg-secondary);
  border-radius: 50%;
  animation: blink 1s infinite;
}

@keyframes blink {
  0%, 50% { opacity: 1; }
  51%, 100% { opacity: 0.3; }
}

.cancel-recording {
  background: none;
  border: none;
  color: white;
  cursor: pointer;
  padding: 4px;
  border-radius: 4px;
}

/* Scrollbar styling */
.messages-container::-webkit-scrollbar {
  width: 4px;
}

.messages-container::-webkit-scrollbar-track {
  background: transparent;
}

.messages-container::-webkit-scrollbar-thumb {
  background: #ccc;
  border-radius: 2px;
}

.messages-container::-webkit-scrollbar-thumb:hover {
  background: #999;
}

.attachment-tray {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 6px 12px 0;
}

.attachment-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  background: #eef2f7;
  font-size: 12px;
}

.attachment-remove {
  border: 0;
  background: none;
  cursor: pointer;
  line-height: 1;
}

.attachment-error {
  color: #FF2E88;
  font-size: 12px;
}

.hidden-input {
  display: none;
}

.shared-media-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1200;
}

.shared-media-panel {
  width: min(520px, 94vw);
  max-height: 80vh;
  overflow: auto;
  background: var(--color-bg-secondary, #1e293b);
  border-radius: 12px;
  padding: 16px;
  color: var(--color-text-primary, #e2e8f0);
}

.shared-media-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.shared-media-empty {
  color: #6b7280;
  font-size: 14px;
}

.shared-media-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-top: 12px;
}

.shared-media-item img,
.shared-media-item video {
  width: 100%;
  height: 110px;
  object-fit: cover;
  border-radius: 8px;
}

.shared-media-file {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 110px;
  border-radius: 8px;
  background: #f3f4f6;
}

@media (max-width: 768px) {
  .session-header {
    padding: 4px 6px;
    min-height: 48px;
    gap: 4px;
  }
  .header-left { gap: 6px; }
  .back-btn { padding: 4px; }
  .chat-avatar { width: 32px; height: 32px; }
  .online-indicator { width: 9px; height: 9px; bottom: 0; right: 0; }
  .chat-name { font-size: 14px; margin-bottom: 0; }
  .chat-status { font-size: 11px; line-height: 1.2; }
  .chat-name, .chat-status { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .header-right { gap: 0; flex-shrink: 0; flex-wrap: nowrap; }
  .header-btn { padding: 6px; }

  .message-input-container { padding: 6px 4px calc(6px + env(safe-area-inset-bottom)); }
  .input-area { gap: 6px; align-items: flex-end; }
  .input-btn { width: 36px; height: 36px; padding: 6px; display: flex; align-items: center; justify-content: center; }
  .voice-btn, .send-btn { width: 46px; height: 46px; padding: 0; display: flex; align-items: center; justify-content: center; background: #1976d2; color: #fff; }
  .text-input-container {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 46px;
    align-items: flex-end;
    padding: 5px 4px;
    border-radius: 23px;
  }
  .message-input {
    display: block;
    font-size: 16px;
    line-height: 22px;
    height: 36px;
    max-height: 120px;
    padding: 7px 2px;
    box-sizing: border-box;
    color: inherit;
    scrollbar-width: none;
  }
  .message-input::-webkit-scrollbar { display: none; }
  .message-input::placeholder { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
}
.contact-form-backdrop { position: fixed; inset: 0; z-index: 1100; background: rgba(0, 0, 0, 0.55); display: flex; align-items: center; justify-content: center; padding: 16px; }
.contact-form { width: min(380px, 100%); background: #1e293b; color: #e2e8f0; border: 1px solid #334155; border-radius: 16px; padding: 18px; display: flex; flex-direction: column; gap: 10px; }
.contact-form h3 { margin: 0 0 4px; font-size: 1.05rem; }
.contact-form input { background: #0f172a; border: 1px solid #334155; border-radius: 10px; color: #f8fafc; padding: 10px 12px; font-size: 0.95rem; }
.contact-form-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }
.contact-cancel { background: #334155; color: #e2e8f0; border: none; border-radius: 999px; padding: 8px 16px; cursor: pointer; }
.contact-send { background: #2563eb; color: #fff; border: none; border-radius: 999px; padding: 8px 18px; font-weight: 600; cursor: pointer; }
.contact-send:disabled { opacity: 0.5; cursor: not-allowed; }
</style>
