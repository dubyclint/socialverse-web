<!-- components/chat/message-bubble.vue -->
<!-- UPDATED MESSAGE BUBBLE COMPONENT WITH PEWGIFT INTEGRATION -->

<template>
  <div
    class="message-bubble"
    :class="messageClasses"
    :style="senderStyle"
    @contextmenu="handleContextMenu"
    @click="toggleActions"
    @dblclick="openActions"
  >
    <!-- Sender Avatar (for group chats) -->
    <NuxtLink
      v-if="showAvatar && !isOwn"
      class="message-avatar"
      :to="message.senderId ? `/profile/${message.senderId}` : '#'"
      @click.prevent="avatarClick"
      @dblclick.prevent="openLightbox(message.senderAvatar || '/default-avatar.svg')"
    >
      <img
        :src="message.senderAvatar || '/default-avatar.svg'"
        :alt="message.senderName"
      >
      <PresenceDot
        v-if="!message.senderPageId"
        :user-id="message.senderId"
        :size="9"
      />
    </NuxtLink>

    <!-- Message Content -->
    <div class="message-content">
      <!-- Sender Name (for group chats) -->
      <div
        v-if="showSenderName && !isOwn"
        class="sender-name"
      >
        {{ message.senderName }}
        <VerifiedBadge
          v-if="message.senderVerified"
          :type="message.senderVerifiedType"
          :size="14"
        />
      </div>
      <div
        v-if="message.forwarded && !isDeleted"
        class="forwarded-label"
      >
        <Icon
          name="forward"
          size="12"
        /> Forwarded
      </div>
      <div
        v-if="message.e2ee && !isDeleted"
        class="forwarded-label"
        title="End-to-end encrypted"
      >
        <Icon
          name="lock"
          size="12"
        /> Encrypted
      </div>

      <!-- View Once: no preview and no file URL in the chat; opening is a one-time server call -->
      <button
        v-if="message.viewOnce && !isDeleted"
        type="button"
        class="view-once-pill"
        :class="{ opened: viewOnceDone }"
        :disabled="viewOnceDone || isOwn"
        @click.stop="$emit('openViewOnce', message)"
      >
        <span class="vo-ring">1</span>
        <span>{{ viewOnceLabel }}</span>
      </button>

      <!-- Attachments -->
      <!-- End-to-end encrypted attachments, decrypted on this device -->
      <div
        v-if="sealedFiles.length"
        class="message-attachments"
      >
        <template
          v-for="f in sealedFiles"
          :key="f.url"
        >
          <span
            v-if="!openedFiles[f.url]"
            class="attachment-file"
          >🔒 {{ t('chat.decryptingFile', 'Decrypting…') }}</span>
          <span
            v-else-if="openedFiles[f.url] === 'error'"
            class="attachment-file"
          >🔒 {{ t('chat.fileUnavailable', 'Encrypted file could not be opened') }}</span>
          <img
            v-else-if="f.kind === 'image'"
            :src="openedFiles[f.url]"
            alt=""
            class="attachment-image"
            title="Tap to view full photo"
            @click.stop="openLightbox(openedFiles[f.url]!)"
          >
          <video
            v-else-if="f.kind === 'video'"
            :src="openedFiles[f.url]"
            controls
            playsinline
            class="attachment-video"
          />
          <audio
            v-else-if="f.kind === 'audio'"
            :src="openedFiles[f.url]"
            controls
            class="attachment-audio"
          />
          <a
            v-else
            :href="openedFiles[f.url]"
            :download="f.name"
            class="attachment-file"
          >
            <Icon
              name="paperclip"
              size="16"
            />
            {{ f.name }}
          </a>
        </template>
      </div>
      <div
        v-else-if="message.e2ee && attachments.length"
        class="message-attachments"
      >
        <span class="attachment-file">🔒 {{ t('chat.encryptedFile', 'Encrypted attachment') }}</span>
      </div>
      <div
        v-else-if="attachments.length"
        class="message-attachments"
      >
        <template
          v-for="url in attachments"
          :key="url"
        >
          <img
            v-if="kindOf(url) === 'image'"
            :src="url"
            alt=""
            class="attachment-image"
            title="Tap to view full photo"
            @click.stop="openLightbox(url)"
          >
          <video
            v-else-if="kindOf(url) === 'video'"
            :src="url"
            controls
            playsinline
            class="attachment-video"
          />
          <audio
            v-else-if="kindOf(url) === 'audio'"
            :src="url"
            controls
            class="attachment-audio"
          />
          <a
            v-else
            :href="url"
            target="_blank"
            rel="noopener"
            class="attachment-file"
          >
            <Icon
              name="paperclip"
              size="16"
            />
            {{ fileName(url) }}
          </a>
        </template>
      </div>

      <div
        v-if="message.gift && !isDeleted"
        class="gift-card"
      >
        <span class="gift-card-icon">🎁</span>
        <span class="gift-card-body">
          <strong>{{ message.gift.name }}<template v-if="message.gift.quantity > 1"> ×{{ message.gift.quantity }}</template></strong>
          <span class="gift-card-label">{{ isOwn ? 'Gift sent' : 'Gift received' }}</span>
        </span>
      </div>

      <div
        v-if="contactCard && !isDeleted"
        class="contact-card"
      >
        <span class="contact-card-avatar"><Icon
          name="user"
          size="20"
        /></span>
        <span class="contact-card-body">
          <strong>{{ contactCard.name }}</strong>
          <span>{{ contactCard.phone }}</span>
        </span>
        <a
          :href="`tel:${contactCard.phone.replace(/[^+\d]/g, '')}`"
          class="contact-card-action"
          title="Call"
          @click.stop
        ><Icon
          name="phone"
          size="16"
        /></a>
        <button
          type="button"
          class="contact-card-action"
          title="Copy number"
          @click.stop="copyContact"
        >
          <Icon
            name="copy"
            size="16"
          />
        </button>
      </div>

      <!-- Main Message -->
      <div
        v-if="!contactCard && (message.content || isDeleted || message.replyTo)"
        class="message-text"
      >
        <div
          v-if="statusReply && !isDeleted"
          class="quoted-message status-quote"
        >
          <span class="quoted-bar" />
          <span class="quoted-body">
            <strong class="quoted-sender">Status</strong>
            <span class="quoted-text">{{ statusReply.preview }}</span>
          </span>
        </div>
        <div
          v-if="message.replyTo && !isDeleted"
          class="quoted-message"
        >
          <span class="quoted-bar" />
          <span class="quoted-body">
            <strong
              v-if="message.replyTo.senderName"
              class="quoted-sender"
            >{{ message.replyTo.senderName }}</strong>
            <span class="quoted-text">{{ quotedText }}</span>
          </span>
        </div>
        <p
          v-if="isDeleted"
          class="deleted-text"
        >
          This message was deleted
        </p>
        <p
          v-else
          :class="{ 'translated-text': isTranslated }"
        >
          <template
            v-for="(seg, i) in linkSegments(isTranslated ? translatedContent : (statusReply ? statusReply.text : message.content))"
            :key="i"
          >
            <a
              v-if="seg.href"
              :href="seg.href"
              target="_blank"
              rel="noopener noreferrer nofollow"
              class="message-link"
              @click.stop="openLink(seg.href, $event)"
            >{{ seg.text }}</a>
            <template v-else>
              {{ seg.text }}
            </template>
          </template>
        </p>
        <span
          v-if="isEdited"
          class="edited-badge"
        >(edited)</span>
      </div>

      <!-- Reactions -->
      <div
        v-if="message.reactions?.length"
        class="message-reactions"
      >
        <button
          v-for="reaction in message.reactions"
          :key="reaction.emoji"
          class="reaction-chip"
          :class="{ mine: reaction.reacted }"
          @click="react(reaction.emoji)"
        >
          {{ reaction.emoji }} {{ reaction.count }}
        </button>
      </div>

      <!-- Message Actions: text actions first, reactions last (WhatsApp order) -->
      <div
        v-if="showActions"
        class="message-actions-backdrop"
        @click.stop="closeActions"
      />
      <div
        v-if="showActions"
        class="message-actions"
        @click.stop="closeActions"
      >
        <button
          v-if="!isDeleted"
          class="action-btn reply-btn"
          title="Reply"
          @click="$emit('reply', message)"
        >
          Reply <Icon
            name="corner-up-left"
            size="14"
          />
        </button>
        <button
          v-if="!isDeleted && (message.content || attachments.length)"
          class="action-btn copy-btn"
          title="Copy"
          @click="copyMessage"
        >
          {{ copied ? 'Copied' : 'Copy' }} <Icon
            name="copy"
            size="14"
          />
        </button>
        <button
          v-if="!isDeleted && !message.gift && !sealedFiles.length && !(message.e2ee && attachments.length) && (message.content || attachments.length)"
          class="action-btn forward-btn"
          title="Forward"
          @click="$emit('forward', message)"
        >
          Forward <Icon
            name="forward"
            size="14"
          />
        </button>
        <button
          v-if="message.id"
          class="action-btn delete-btn"
          title="Delete message"
          @click="$emit('delete', message.id)"
        >
          Delete <Icon
            name="trash-2"
            size="14"
          />
        </button>
        <button
          v-if="!isTranslated && !isDeleted && message.content && !message.e2ee"
          class="action-btn translate-btn"
          :disabled="isTranslating"
          title="Translate message"
          @click="translateMessage"
        >
          {{ isTranslating ? 'Translating...' : 'Translate' }} <Icon
            name="globe"
            size="14"
          />
        </button>
        <button
          v-if="isOwn && !isDeleted && canEdit()"
          class="action-btn edit-btn"
          title="Edit message"
          @click="$emit('edit', message)"
        >
          Edit <Icon
            name="edit-2"
            size="14"
          />
        </button>
        <button
          v-if="message.id"
          class="action-btn select-btn"
          title="Select messages"
          @click="$emit('select', message.id)"
        >
          Select <Icon
            name="check-square"
            size="14"
          />
        </button>
        <button
          v-if="!isOwn && !isDeleted"
          class="action-btn pewgift-btn"
          title="Send pewgift to sender"
          @click="openGiftModal"
        >
          Pewgift <Icon
            name="gift"
            size="14"
          />
        </button>
        <template v-if="!isDeleted">
          <button
            v-for="emoji in quickReactions"
            :key="emoji"
            class="action-btn reaction-btn"
            :title="`React ${emoji}`"
            @click="react(emoji)"
          >
            {{ emoji }}
          </button>
        </template>
      </div>

      <!-- Timestamp -->
      <div class="message-time">
        <span>{{ formatTime(message.timestamp) }}</span>
        <span
          v-if="isOwn && message.status"
          class="message-status"
          :class="message.status"
          :title="statusLabel"
        >
          <template v-if="message.status === 'sending'">🕘</template>
          <template v-else-if="message.status === 'failed'">!</template>
          <template v-else-if="message.status === 'sent'">✓</template>
          <template v-else>✓✓</template>
        </span>
      </div>
    </div>

    <!-- Pewgift Modal -->
    <div
      v-if="showGiftModal"
      class="modal-overlay"
      @click="showGiftModal = false"
    >
      <div
        class="gift-modal"
        @click.stop
      >
        <div class="modal-header">
          <h4>🎁 Send Pewgift to {{ message.senderName }}</h4>
          <button
            class="close-btn"
            @click="showGiftModal = false"
          >
            <Icon
              name="x"
              size="20"
            />
          </button>
        </div>

        <div class="modal-body">
          <!-- Gift Selection -->
          <div class="gift-selection">
            <div 
              v-for="gift in availableGifts"
              :key="gift.id"
              class="gift-item"
              :class="{ selected: selectedGift?.id === gift.id }"
              @click="selectedGift = gift"
            >
              <img
                v-if="gift.icon_url"
                :src="gift.icon_url"
                alt=""
                class="gift-icon"
              >
              <div class="gift-info">
                <div class="gift-name">
                  {{ gift.name }}
                </div>
                <div class="gift-value">
                  {{ gift.cost_credits }} PEW
                </div>
              </div>
            </div>
          </div>

          <p
            v-if="!availableGifts.length"
            class="gift-empty"
          >
            Loading gifts…
          </p>

          <!-- Quantity -->
          <div class="custom-amount-section">
            <label>Quantity</label>
            <input 
              v-model.number="customAmount" 
              type="number" 
              min="1" 
              placeholder="1"
              class="amount-input"
            >
          </div>

          <!-- Send Button -->
          <button 
            class="send-btn" 
            :disabled="!selectedGift || loading"
            @click="sendPewgift"
          >
            <Icon
              v-if="!loading"
              name="send"
              size="16"
            />
            {{ loading ? 'Sending...' : 'Send Pewgift' }}
          </button>
        </div>

        <!-- Success/Error Messages -->
        <div
          v-if="giftError"
          class="error-message"
        >
          {{ giftError }}
        </div>
        <div
          v-if="giftSuccess"
          class="success-message"
        >
          ✓ Pewgift sent successfully!
        </div>
      </div>
    </div>
    <MediaLightbox
      :src="lightboxSrc"
      :alt="message.senderName"
      @close="lightboxSrc = null"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import MediaLightbox from './media-lightbox.vue'
import PresenceDot from '~/components/presence-dot.vue'
import VerifiedBadge from '~/components/VerifiedBadge.vue'
import { t } from '~/composables/use-I18n'
import { openFile, type E2eeFile } from '~/utils/e2ee-file'

interface Message {
  e2ee?: string
  forwarded?: boolean
  senderPageId?: string
  id?: string
  senderId?: string
  senderName: string
  senderVerified?: boolean
  senderVerifiedType?: string | null
  senderAvatar?: string
  content: string
  timestamp?: string | Date | number
  status?: 'sending' | 'sent' | 'delivered' | 'read' | 'failed'
  messageType?: string
  gift?: { name: string, quantity: number }
  attachments?: string[]
  e2eeFiles?: E2eeFile[]
  viewOnce?: { kind: 'image' | 'video', openedByMe?: boolean, openedCount?: number, burned?: boolean }
  replyTo?: { id: string, senderId: string, content: string, senderName?: string, deleted?: boolean }
  reactions?: { emoji: string, count: number, reacted: boolean }[]
  editedAt?: string
  deleted?: boolean
  isEdited?: boolean
  isDeleted?: boolean
}

interface Gift {
  id: string
  name: string
  cost_credits: number
  icon_url: string | null
}

const props = defineProps<{
  message: Message
  chatId?: string
  isOwn?: boolean
  showAvatar?: boolean
  showSenderName?: boolean
  selectionMode?: boolean
}>()

const emit = defineEmits<{
  edit: [message: Message]
  delete: [messageId: string]
  reply: [message: Message]
  forward: [message: Message]
  react: [messageId: string, emoji: string]
  gifted: []
  select: [messageId: string]
  openViewOnce: [message: Message]
}>()

// Matches the server-side edit window in the socket gateway.
const EDIT_WINDOW_MS = 10 * 60 * 1000
const canEdit = (): boolean => {
  if (props.message.gift || props.message.e2ee || !props.message.timestamp) return false
  return Date.now() - new Date(props.message.timestamp).getTime() < EDIT_WINDOW_MS
}

const copied = ref(false)
const copyMessage = async (): Promise<void> => {
  const text = [props.message.content, ...(props.message.attachments ?? [])].filter(Boolean).join('\n')
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    document.body.appendChild(area)
    area.select()
    document.execCommand('copy')
    area.remove()
  }
  copied.value = true
  setTimeout(() => { copied.value = false }, 1500)
}

const lightboxSrc = ref<string | null>(null)
const openLightbox = (src: string): void => {
  if (avatarTimer) clearTimeout(avatarTimer)
  avatarTimer = null
  lightboxSrc.value = src
}

// Single tap opens the profile; a double tap opens the photo instead.
let avatarTimer: ReturnType<typeof setTimeout> | null = null
const avatarClick = (): void => {
  if (avatarTimer) return
  avatarTimer = setTimeout(() => {
    avatarTimer = null
    if (props.message.senderId) void navigateTo(`/profile/${props.message.senderId}`)
  }, 280)
}

const quickReactions = ['👍', '❤️', '😂', '😮', '😢', '🙏']

// Links in messages are tappable; only http(s) is ever linked, so no script URLs.
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"]+[^\s<>".,:;'!?)\]]/gi
const linkSegments = (text?: string | null): { text: string, href?: string }[] => {
  const value = text ?? ''
  const out: { text: string, href?: string }[] = []
  let last = 0
  for (const m of value.matchAll(URL_RE)) {
    const at = m.index ?? 0
    let url = m[0]
    // Keep a closing ")" that balances one inside the URL, e.g. wiki/Foo_(bar).
    while (value[at + url.length] === ')' && (url.match(/\(/g)?.length ?? 0) > (url.match(/\)/g)?.length ?? 0)) url += ')'
    if (at > last) out.push({ text: value.slice(last, at) })
    out.push({ text: url, href: url.toLowerCase().startsWith('www.') ? `https://${url}` : url })
    last = at + url.length
  }
  if (last < value.length) out.push({ text: value.slice(last) })
  return out
}
// Viorp links stay inside the app; everything else opens in the browser.
const openLink = (href: string, event: MouseEvent): void => {
  try {
    const url = new URL(href)
    // Media, API and file URLs are served over HTTP, not by app pages.
    const isFile = /^\/(media|api|_nuxt)\//.test(url.pathname) || /\.(png|jpe?g|gif|webp|avif|svg|mp4|webm|mov|m3u8|mp3|m4a|ogg|wav|pdf|docx?|xlsx?|pptx?|zip|txt|csv|json|html?|xml|webmanifest|ico|js|css)$/i.test(url.pathname)
    if (/(^|\.)viorp\.com$/i.test(url.hostname) && !isFile) {
      event.preventDefault()
      void navigateTo(`${url.pathname}${url.search}${url.hash}`)
    }
  } catch { /* malformed: let the browser handle it */ }
}

// Only one message shows its action strip at a time, chat-wide.
const openActionsId = useState<string | null>('chat-open-actions', () => null)
const showActions = computed(() => Boolean(props.message.id) && openActionsId.value === props.message.id)
const closeActions = (): void => {
  openActionsId.value = null
}
// Tap, double-tap and long-press all open the same action sheet (reactions, Reply, Copy, Forward, Delete, Translate, Edit, Select, Pewgift).
const openActions = (): void => {
  if (!props.message.id || isDeleted.value || props.selectionMode) return
  openActionsId.value = props.message.id
}
const toggleActions = (event: MouseEvent): void => {
  const target = event.target as HTMLElement | null
  if (target?.closest('a, button, audio, video, input, .modal-overlay')) return
  if (!props.message.id || isDeleted.value || props.selectionMode) return
  openActionsId.value = showActions.value ? null : props.message.id
}

// The selection bar can ask one message to translate itself.
const translateRequest = useState<string | null>('chat-translate-request', () => null)
watch(translateRequest, (id) => {
  if (!id || id !== props.message.id) return
  translateRequest.value = null
  if (!isTranslated.value && !isTranslating.value) void translateMessage()
})

const SENDER_HUES = [200, 280, 330, 25, 140, 45, 175, 255]
const senderStyle = computed(() => {
  if (props.isOwn || !props.message.senderId) return undefined
  let hash = 0
  for (const ch of props.message.senderId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return { '--sender-hue': String(SENDER_HUES[hash % SENDER_HUES.length]) }
})

const attachments = computed(() => props.message.attachments ?? [])
const sealedFiles = computed(() => props.message.e2eeFiles ?? [])
const openedFiles = ref<Record<string, string>>({})
watch(sealedFiles, (files) => {
  for (const f of files) {
    if (openedFiles.value[f.url]) continue
    openFile(f)
      .then((url) => { openedFiles.value = { ...openedFiles.value, [f.url]: url } })
      .catch(() => { openedFiles.value = { ...openedFiles.value, [f.url]: 'error' } })
  }
}, { immediate: true })
const viewOnceDone = computed(() => {
  const v = props.message.viewOnce
  return Boolean(v && (v.burned || (props.isOwn ? false : v.openedByMe)))
})
const viewOnceLabel = computed(() => {
  const v = props.message.viewOnce
  if (!v) return ''
  const what = v.kind === 'video' ? t('chat.viewOnceVideo', 'Video') : t('chat.viewOncePhoto', 'Photo')
  if (props.isOwn) return (v.openedCount ?? 0) > 0 ? t('chat.viewOnceOpened', 'Opened') : what
  return v.openedByMe || v.burned ? t('chat.viewOnceOpened', 'Opened') : what
})
const IMAGE_EXT = /\.(jpe?g|png|gif|webp|avif|heic|heif|bmp|svg)(\?|#|$)/i
const VIDEO_EXT = /\.(mp4|webm|mov|m4v|3gp|mkv)(\?|#|$)/i
const AUDIO_EXT = /\.(mp3|m4a|aac|ogg|oga|opus|wav|weba)(\?|#|$)/i
/** Attachments are rendered by their own file type, so a photo sent as a "file" still opens full screen. */
const kindOf = (url: string): 'image' | 'video' | 'audio' | 'file' => {
  if (IMAGE_EXT.test(url)) return 'image'
  if (VIDEO_EXT.test(url)) return 'video'
  if (AUDIO_EXT.test(url)) return 'audio'
  const type = props.message.messageType
  return type === 'image' || type === 'video' || type === 'audio' ? type : 'file'
}
const isDeleted = computed(() => Boolean(props.message.deleted ?? props.message.isDeleted))
const contactCard = computed(() => {
  if (props.message.messageType !== 'contact' || !props.message.content) return null
  const [nameLine = '', phoneLine = ''] = props.message.content.split('\n')
  const name = nameLine.replace(/^👤\s*/, '').trim()
  const phone = phoneLine.replace(/^📞\s*/, '').trim()
  return name && phone ? { name, phone } : null
})
const statusReply = computed(() => {
  if (props.message.messageType !== 'status_reply' || !props.message.content) return null
  const [first = '', ...rest] = props.message.content.split('\n')
  return { preview: first.replace(/^↩️\s*Status:\s*/, '').trim(), text: rest.join('\n') }
})
const copyContact = async (): Promise<void> => {
  if (!contactCard.value) return
  try {
    await navigator.clipboard.writeText(contactCard.value.phone)
  } catch {
    /* clipboard unavailable */
  }
}
const quotedText = computed(() => {
  const quoted = props.message.replyTo
  if (!quoted) return ''
  if (quoted.deleted) return 'Message deleted'
  return quoted.content || 'Attachment'
})
const isEdited = computed(() => Boolean(props.message.editedAt ?? props.message.isEdited))

const fileName = (url: string): string => {
  const parts = url.split('/')
  return decodeURIComponent(parts[parts.length - 1] ?? 'file')
}

const react = (emoji: string): void => {
  if (!props.message.id) return
  emit('react', props.message.id, emoji)
}

// State
const isTranslated = ref(false)
const translatedContent = ref('')
const isTranslating = ref(false)
const showGiftModal = ref(false)
const selectedGift = ref<Gift | null>(null)
const customAmount = ref(0)
const loading = ref(false)
const giftError = ref('')
const giftSuccess = ref(false)

// Gift catalog, loaded from the server the first time the modal opens.
const availableGifts = ref<Gift[]>([])
const giftsLoaded = ref(false)

const loadGifts = async (): Promise<void> => {
  if (giftsLoaded.value) return
  try {
    const response = await $fetch<{ success: boolean, data: Gift[] }>('/api/pewgift/types')
    availableGifts.value = response.data ?? []
    giftsLoaded.value = true
  } catch (error) {
    console.error('Failed to load gift catalog:', error)
    giftError.value = 'Could not load gifts'
  }
}

const openGiftModal = async (): Promise<void> => {
  showGiftModal.value = true
  await loadGifts()
}

// Computed
const messageClasses = computed(() => ({
  'own-message': props.isOwn,
  'other-message': !props.isOwn
}))

const pewgiftQuantity = computed(() => (customAmount.value > 0 ? customAmount.value : 1))

// Methods
const statusLabel = computed(() => {
  switch (props.message.status) {
    case 'sending': return 'Sending'
    case 'failed': return 'Failed to send'
    case 'sent': return 'Sent'
    case 'delivered': return 'Delivered'
    case 'read': return 'Read'
    default: return ''
  }
})

const formatTime = (timestamp?: string | Date | number): string => {
  if (!timestamp) return ''
  const date = new Date(timestamp)
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
}

const translateMessage = async () => {
  // Encrypted text never goes to the server's translator.
  if (props.message.e2ee) return
  isTranslating.value = true
  try {
    const response = await $fetch<{ success: boolean, data?: { translated: string } }>(
      '/api/chat/translate',
      {
        method: 'POST',
        body: {
          text: props.message.content,
          targetLanguage: navigator.language?.split('-')[0] || 'en'
        }
      }
    )
    translatedContent.value = response.data?.translated ?? props.message.content
    isTranslated.value = Boolean(response.data?.translated)
  } catch (error) {
    const data = (error as { data?: { statusMessage?: string } })?.data
    translatedContent.value = data?.statusMessage || 'Translation failed'
    isTranslated.value = true
  } finally {
    isTranslating.value = false
  }
}

const sendPewgift = async () => {
  if (!selectedGift.value) {
    giftError.value = 'Please select a gift'
    return
  }
  if (!props.chatId || !props.message.senderId) {
    giftError.value = 'This conversation cannot receive gifts'
    return
  }

  loading.value = true
  giftError.value = ''
  giftSuccess.value = false

  try {
    await $fetch('/api/pewgift/send-to-chat', {
      method: 'POST',
      body: {
        chatId: props.chatId,
        recipientId: props.message.senderId,
        giftTypeId: selectedGift.value.id,
        quantity: pewgiftQuantity.value
      }
    })

    giftSuccess.value = true
    emit('gifted')
    setTimeout(() => {
      showGiftModal.value = false
      selectedGift.value = null
      customAmount.value = 0
      giftSuccess.value = false
    }, 1500)
  } catch (error: unknown) {
    const detail = (error as { data?: { statusMessage?: string } })?.data?.statusMessage
    giftError.value = detail || 'Failed to send pewgift. Please try again.'
  } finally {
    loading.value = false
  }
}

const handleContextMenu = (event: MouseEvent) => {
  event.preventDefault()
  if (!props.message.id) return
  // While selecting, long-press adds/removes the message; otherwise it opens the same sheet as a tap.
  if (props.selectionMode) {
    emit('select', props.message.id)
    return
  }
  openActions()
}
</script>

<style scoped>
.forwarded-label {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-style: italic;
  opacity: 0.75;
  margin-bottom: 0;
}

.message-bubble {
  display: flex;
  gap: 8px;
  margin-bottom: 0;
  animation: fadeIn 0.2s ease;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.own-message {
  flex-direction: row-reverse;
}

.own-message .message-content {
  align-items: flex-end;
}

.other-message .message-content {
  align-items: flex-start;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.message-avatar {
  position: relative;
  flex-shrink: 0;
}

.message-avatar img {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  object-fit: cover;
}

.message-content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

/* One spacing rule for every kind of message (text, audio, file, gift, call, video): the column gap. */
.message-content > :where(.gift-card, .contact-card, .message-text, .message-attachments, .message-reactions, .forwarded-label, .message-time) {
  margin-top: 0;
  margin-bottom: 0;
}

.message-link {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 2px;
  word-break: break-all;
}

.sender-name {
  font-weight: 700;
  font-size: 12px;
  color: hsl(var(--sender-hue, 200) 85% 70%);
}

.gift-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 14px;
  background: linear-gradient(135deg, #f59e0b, #db2777);
  color: #fff;
}

.gift-card-icon {
  font-size: 26px;
  line-height: 1;
}

.gift-card-body {
  display: flex;
  flex-direction: column;
  font-size: 14px;
}

.gift-card-label {
  font-size: 11.5px;
  opacity: 0.85;
}

.message-text {
  max-width: min(520px, 78vw);
  background: var(--chat-bubble-other, hsl(var(--sender-hue, 220) 18% 20%));
  color: var(--color-text-primary, #f3f4f6);
  padding: 7px 11px;
  border-radius: 14px 14px 14px 4px;
  word-wrap: break-word;
  box-shadow: 0 1px 1px rgba(0, 0, 0, 0.18);
}

.message-text p {
  margin: 0;
  font-size: 14px;
  line-height: 1.4;
}

.translated-text {
  font-style: italic;
  color: #555;
}

.edited-badge {
  font-size: 11px;
  color: #999;
  margin-left: 4px;
}

.own-message .message-text {
  background: var(--chat-bubble-own, linear-gradient(135deg, #2563eb, #7c3aed));
  color: #ffffff;
  border-radius: 14px 14px 4px 14px;
}

.message-actions {
  display: flex;
  gap: 6px;
  max-width: min(520px, 86vw);
  overflow-x: auto;
  white-space: nowrap;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  margin: 2px 0 6px;
  padding: 6px;
  border-radius: 999px;
  background: rgba(17, 24, 39, 0.96);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
  animation: fadeIn 0.15s ease;
}

.message-actions::-webkit-scrollbar {
  display: none;
}

.message-actions .action-btn {
  flex-shrink: 0;
  border: none;
  border-radius: 999px;
  color: #e5e7eb;
  background: rgba(255, 255, 255, 0.06);
}

.message-actions .select-btn, .message-actions .delete-btn { font-weight: 600; }
.action-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  background: none;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s ease;
  color: #666;
}

.action-btn:hover:not(:disabled) {
  background: #e9ecef;
  border-color: #999;
  color: #333;
}

.action-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.message-time {
  font-size: 11px;
  color: #999;
  margin-top: 4px;
  display: flex;
  align-items: center;
  gap: 4px;
}

.message-status.read { color: #3b82f6; }
.message-status.failed { color: #ef4444; font-weight: 700; }

/* Modal Styles */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.gift-modal {
  background: white;
  border-radius: 12px;
  padding: 24px;
  max-width: 450px;
  width: 90%;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
  animation: slideUp 0.3s ease;
}

@keyframes slideUp {
  from {
    transform: translateY(20px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}

.modal-header h4 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}

.close-btn {
  background: none;
  border: none;
  cursor: pointer;
  color: #666;
  padding: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: color 0.2s ease;
}

.close-btn:hover {
  color: #333;
}

.modal-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.gift-selection {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.gift-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border: 2px solid #ddd;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.gift-item:hover {
  border-color: #007bff;
  background: #f8f9fa;
}

.gift-item.selected {
  border-color: #007bff;
  background: #e7f1ff;
}

.gift-emoji {
  font-size: 24px;
}

.gift-info {
  flex: 1;
}

.gift-name {
  font-weight: 600;
  font-size: 13px;
}

.gift-value {
  font-size: 12px;
  color: #666;
}

.custom-amount-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.custom-amount-section label {
  font-weight: 600;
  font-size: 13px;
  color: #333;
}

.amount-input {
  padding: 10px 12px;
  border: 1px solid #ddd;
  border-radius: 6px;
  font-size: 14px;
  transition: border-color 0.2s ease;
}

.amount-input:focus {
  outline: none;
  border-color: #007bff;
  box-shadow: 0 0 0 3px rgba(0, 123, 255, 0.1);
}

.send-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  border: none;
  border-radius: 6px;
  font-weight: 600;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.3s ease;
}

.send-btn:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(102, 126, 234, 0.4);
}

.send-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.error-message {
  padding: 12px;
  background: #fee;
  color: #c33;
  border-radius: 6px;
  font-size: 13px;
  text-align: center;
}

.success-message {
  padding: 12px;
  background: #efe;
  color: #3c3;
  border-radius: 6px;
  font-size: 13px;
  text-align: center;
}

.quoted-message {
  display: flex;
  gap: 8px;
  align-items: stretch;
  margin-bottom: 4px;
  padding: 6px 8px;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.28);
  font-size: 12.5px;
}

.quoted-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.quoted-sender {
  color: var(--color-aurora-mint, #6FFFD4);
  font-size: 12px;
}

.quoted-text {
  color: rgba(255, 255, 255, 0.72);
  font-style: italic;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.quoted-bar {
  width: 3px;
  border-radius: 2px;
  background: var(--color-aurora-mint, #6FFFD4);
}

.message-attachments {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 6px;
}

.attachment-image,
.attachment-video {
  max-width: min(320px, 70vw);
  border-radius: 12px;
}

.attachment-audio {
  width: min(280px, 70vw);
}

.attachment-file {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  text-decoration: underline;
  word-break: break-all;
}

.message-reactions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}

.reaction-chip {
  border: 1px solid var(--color-border, #1F2937);
  background: transparent;
  border-radius: 999px;
  padding: 2px 8px;
  font-size: 12px;
  cursor: pointer;
}

.reaction-chip.mine {
  border-color: var(--color-aurora-mint, #6FFFD4);
}

.deleted-text {
  font-style: italic;
  opacity: 0.6;
}
.contact-card { display: flex; align-items: center; gap: 10px; min-width: 220px; padding: 10px 12px; border-radius: 14px; background: var(--chat-bubble-other, #1f2937); color: #f8fafc; }
.own-message .contact-card { background: var(--chat-bubble-own, linear-gradient(135deg, #2563eb, #7c3aed)); }
.contact-card-avatar { width: 38px; height: 38px; border-radius: 999px; background: rgba(255, 255, 255, 0.15); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.contact-card-body { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.contact-card-body strong { font-size: 0.95rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.contact-card-body span { font-size: 0.82rem; opacity: 0.85; }
.contact-card-action { width: 32px; height: 32px; border-radius: 999px; background: rgba(255, 255, 255, 0.15); color: inherit; border: none; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; }

.message-actions-backdrop { display: none; }

/* Mobile: the action strip becomes a bottom sheet instead of a sideways-scrolling pill over the thread. */
@media (max-width: 768px) {
  .message-actions-backdrop { display: block; position: fixed; inset: 0; z-index: 1200; background: rgba(0, 0, 0, 0.45); }
  .message-actions {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 1201;
    max-width: none; margin: 0;
    display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px;
    overflow: visible; white-space: normal;
    padding: 14px 12px calc(14px + env(safe-area-inset-bottom));
    border-radius: 18px 18px 0 0;
    background: #111827;
  }
  .message-actions .action-btn {
    flex-direction: column-reverse; justify-content: center; gap: 4px;
    min-height: 60px; padding: 8px 4px; border-radius: 12px; font-size: 12px;
  }
  .message-actions .action-btn:hover:not(:disabled) { background: rgba(255, 255, 255, 0.06); color: #e5e7eb; border-color: transparent; }
  .message-actions .reaction-btn { grid-row: 1; min-height: 44px; font-size: 22px; padding: 4px; }
  .message-actions:has(.reaction-btn) { grid-template-columns: repeat(6, 1fr); }
  .message-actions:has(.reaction-btn) .action-btn:not(.reaction-btn) { grid-column: span 2; }
}
.view-once-pill { display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 999px; border: 1px solid rgba(34, 211, 238, .5); background: rgba(8, 145, 178, .18); color: inherit; font-weight: 600; font-size: 14px; cursor: pointer; }
.view-once-pill:disabled { cursor: default; }
.view-once-pill.opened { opacity: .6; border-style: dashed; }
.vo-ring { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: 50%; border: 2px solid currentColor; font-size: 11px; font-weight: 800; }
</style>
