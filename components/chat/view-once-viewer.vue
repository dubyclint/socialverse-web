<template>
  <Teleport to="body">
    <div
      class="vo-viewer"
      :class="{ hidden: obscured }"
      role="dialog"
      aria-modal="true"
      @contextmenu.prevent
      @dragstart.prevent
      @selectstart.prevent
      @copy.prevent
    >
      <button class="vo-close" :aria-label="$t('chat.close', 'Close')" @click="close">✕</button>
      <p v-if="error" class="vo-msg">{{ error }}</p>
      <p v-else-if="!url" class="vo-msg">{{ $t('chat.viewOnceOpening', 'Opening…') }}</p>
      <template v-else>
        <img v-if="kind === 'image'" :src="url" alt="" draggable="false" class="vo-media" @error="close">
        <video
          v-else
          :src="url"
          class="vo-media"
          autoplay
          playsinline
          controlslist="nodownload nofullscreen noremoteplayback"
          disablepictureinpicture
          disableremoteplayback
          @ended="close"
          @error="close"
        />
        <span class="vo-mark">{{ watermark }}</span>
      </template>
      <p class="vo-note">{{ $t('chat.viewOnceNote', 'View once · this closes when you leave and cannot be opened again') }}</p>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { Capacitor } from '@capacitor/core'

const props = defineProps<{ messageId: string, watermark: string }>()
const emit = defineEmits<{ close: [opened: boolean] }>()

const url = ref<string | null>(null)
const kind = ref<'image' | 'video'>('image')
const error = ref('')
const obscured = ref(false)
let opened = false
let privacyOn = false
let closed = false
const opening = new AbortController()

// Android: FLAG_SECURE (screenshots/recordings come out black). iOS: hidden in the app switcher.
// Guarded so an older installed app without the native plugin still opens the media.
const privacy = async (on: boolean) => {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('PrivacyScreen')) return
  try {
    const { PrivacyScreen } = await import('@capacitor-community/privacy-screen')
    await (on ? PrivacyScreen.enable() : PrivacyScreen.disable())
    privacyOn = on
  } catch { /* plugin missing in this build */ }
}

const close = async () => {
  if (closed) return
  closed = true
  url.value = null
  if (!opened) opening.abort()
  if (privacyOn) await privacy(false)
  if (opened) void $fetch(`/api/chat/view-once/${props.messageId}/close`, { method: 'POST' }).catch(() => undefined)
  emit('close', opened)
}

// Leaving the app/tab or switching windows (e.g. to a screen-capture tool) ends the viewing.
const onHidden = () => { if (document.hidden) void close() }
const onBlur = () => { obscured.value = true }
const onFocus = () => { obscured.value = false }
const onKey = (e: KeyboardEvent) => {
  if (e.key === 'PrintScreen' || ((e.metaKey || e.ctrlKey) && e.shiftKey && /^[345s]$/i.test(e.key))) void close()
  if (e.key === 'Escape') void close()
}

onMounted(async () => {
  document.addEventListener('visibilitychange', onHidden)
  window.addEventListener('blur', onBlur)
  window.addEventListener('focus', onFocus)
  window.addEventListener('keydown', onKey)
  await privacy(true)
  try {
    const res = await $fetch<{ url: string, kind: 'image' | 'video' }>(`/api/chat/view-once/${props.messageId}/open`, { method: 'POST', signal: opening.signal })
    opened = true
    if (closed) return
    kind.value = res.kind
    url.value = res.url
  } catch (e) {
    if (closed) return
    const err = e as { data?: { statusMessage?: string }, statusMessage?: string }
    error.value = err?.data?.statusMessage || err?.statusMessage || 'Could not open this media'
    opened = /already/i.test(error.value)
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onHidden)
  window.removeEventListener('blur', onBlur)
  window.removeEventListener('focus', onFocus)
  window.removeEventListener('keydown', onKey)
  void close()
})
</script>

<style scoped>
.vo-viewer { position: fixed; inset: 0; z-index: 9999; background: #000; display: flex; align-items: center; justify-content: center; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.vo-viewer.hidden .vo-media { filter: blur(40px); }
.vo-media { max-width: 100%; max-height: 100%; object-fit: contain; pointer-events: none; }
video.vo-media { pointer-events: auto; }
.vo-close { position: absolute; top: max(12px, env(safe-area-inset-top)); right: 12px; z-index: 2; width: 40px; height: 40px; border-radius: 50%; border: 0; background: rgba(255,255,255,.15); color: #fff; font-size: 18px; }
.vo-msg { color: #e2e8f0; font-size: 15px; padding: 24px; text-align: center; }
.vo-note { position: absolute; bottom: max(14px, env(safe-area-inset-bottom)); left: 0; right: 0; text-align: center; color: #94a3b8; font-size: 12px; }
.vo-mark { position: absolute; inset: auto 0 45% 0; text-align: center; color: rgba(255,255,255,.18); font-size: 22px; font-weight: 700; transform: rotate(-20deg); pointer-events: none; }
</style>
