<template>
  <div class="create-post-page">
    <header class="page-header">
      <div class="header-content">
        <button
          class="back-btn"
          @click="goBack"
        >
          {{ $t('ui.back_c32a', '← Back') }}
        </button>
        <h1 class="page-title">
          {{ $t('ui.create_post_5808', 'Create Post') }}
        </h1>
        <div class="header-spacer" />
      </div>
    </header>

    <main class="page-content">
      <div class="create-post-container">
        <section class="form-section">
          <div class="composer-head">
            <img
              v-if="userAvatar"
              :src="userAvatar"
              :alt="userName"
              class="user-avatar"
            >
            <div
              v-else
              class="user-avatar-placeholder"
            >
              {{ userInitials }}
            </div>
            <div class="user-details">
              <h2 class="user-name">
                {{ userName }}
              </h2>
              <p class="user-handle">
                @{{ userHandle }}
              </p>
            </div>
          </div>

          <textarea
            id="post-content"
            v-model="postContent"
            :placeholder="$t('ui.what_s_on_your_mind_1a5b', 'What\'s on your mind?')"
            class="post-editor"
            rows="6"
            maxlength="2000"
          />
          <div class="editor-footer">
            <span :class="{ 'char-warning': postContent.length > 1800 }">{{ postContent.length }}/2000</span>
          </div>

          <div
            v-if="!mediaItems.length && postContent.trim().length <= QUOTE_MAX_CHARS"
            class="quote-picker"
            role="radiogroup"
            :aria-label="$t('ui.post_background_70bf', 'Post background')"
          >
            <button
              type="button"
              class="quote-swatch plain"
              :class="{ on: !quoteBg }"
              :aria-label="$t('ui.no_background_4160', 'No background')"
              @click="quoteBg = ''"
            >
              {{ $t('ui.aa_2c41', 'Aa') }}
            </button>
            <button
              v-for="(css, key) in QUOTE_BACKGROUNDS"
              :key="key"
              type="button"
              class="quote-swatch"
              :class="{ on: quoteBg === key }"
              :style="{ background: css }"
              :aria-label="`${key} background`"
              @click="quoteBg = String(key)"
            />
          </div>
          <div
            v-if="quoteActive && postContent.trim()"
            class="quote-preview"
            :style="{ background: QUOTE_BACKGROUNDS[quoteBg] }"
          >
            <p>{{ postContent }}</p>
          </div>

          <div
            v-if="mediaItems.length"
            class="media-preview-grid"
          >
            <div
              v-for="(item, index) in mediaItems"
              :key="item.previewUrl"
              class="media-preview"
            >
              <video
                v-if="item.isVideo"
                :src="item.previewUrl"
                controls
                playsinline
                preload="metadata"
              />
              <img
                v-else
                :src="item.previewUrl"
                alt=""
              >
              <button
                class="remove-media-btn"
                :aria-label="$t('ui.remove_e963', 'Remove')"
                @click="removeMedia(index)"
              >
                ✕
              </button>
            </div>
          </div>

          <div
            v-if="uploading"
            class="progress-bar"
          >
            <div
              class="progress-fill"
              :style="{ width: progressPercentage + '%' }"
            />
          </div>

          <div class="upload-buttons">
            <button
              class="upload-btn"
              :disabled="uploading || mediaItems.length >= POST_MEDIA_MAX_ITEMS"
              @click="triggerFileInput"
            >
              <Icon
                name="image"
                size="16"
              /> {{ $t('ui.add_photo_or_video_9e02', 'Add photo or video') }}
            </button>
            <button
              v-if="mediaItems.length === 1"
              type="button"
              class="upload-btn"
              :disabled="uploading"
              @click="openMusic"
            >
              🎵 {{ selectedAudio ? 'Change music' : 'Add music' }}
            </button>
            <span class="upload-hint">{{ $t('ui.up_to_69a8', 'Up to') }} {{ POST_MEDIA_MAX_ITEMS }} {{ $t('ui.items_videos_max_4f4f', 'items · videos max') }} {{ videoLimitMb }}{{ $t('ui.mb_6e97', 'MB') }}</span>
          </div>

          <div
            v-if="mediaItems.length === 1 && showMusic"
            class="music-panel"
          >
            <div class="music-tabs">
              <button
                type="button"
                :class="{ on: musicTab === 'catalog' }"
                @click="musicTab = 'catalog'"
              >
                {{ $t('ui.royalty_free_9897', 'Royalty-free') }}
              </button>
              <button
                type="button"
                :class="{ on: musicTab === 'device' }"
                @click="musicTab = 'device'"
              >
                {{ $t('ui.from_device_f831', 'From device') }}
              </button>
              <button
                type="button"
                :class="{ on: musicTab === 'viorp' }"
                @click="openSounds"
              >
                {{ $t('ui.viorp_sounds', 'Viorp sounds') }}
              </button>
              <button
                type="button"
                class="music-close"
                @click="clearMusic"
              >
                {{ $t('ui.remove_music_17e5', 'Remove music') }}
              </button>
            </div>
            <div
              v-if="musicTab === 'catalog'"
              class="music-catalog"
            >
              <input
                v-model.trim="musicQuery"
                class="music-search"
                :placeholder="$t('ui.search_music_f985', 'Search music')"
                @keyup.enter="loadTracks"
              >
              <p
                v-if="tracksError"
                class="publish-error"
              >
                {{ tracksError }}
              </p>
              <button
                v-for="t in tracks"
                :key="t.id"
                type="button"
                class="music-track"
                :class="{ on: selectedAudio?.id === t.id }"
                @click="pickTrack(t)"
              >
                <img
                  v-if="t.artwork"
                  :src="t.artwork"
                  alt=""
                >
                <span><strong>{{ t.title }}</strong><small>{{ t.artist }} · {{ Math.round(t.duration) }}s</small></span>
              </button>
            </div>
            <div
              v-else-if="musicTab === 'viorp'"
              class="music-catalog"
            >
              <input
                v-model.trim="musicQuery"
                class="music-search"
                :placeholder="$t('ui.search_music_f985', 'Search music')"
                @keyup.enter="loadSounds"
              >
              <p
                v-if="soundsLoaded && !sounds.length"
                class="upload-hint"
              >
                {{ $t('ui.no_viorp_sounds', 'No music videos allow sound reuse yet') }}
              </p>
              <button
                v-for="t in sounds"
                :key="t.id"
                type="button"
                class="music-track"
                :class="{ on: selectedAudio?.soundId === t.id }"
                @click="pickSound(t)"
              >
                <img
                  v-if="t.artwork"
                  :src="t.artwork"
                  alt=""
                >
                <span><strong>{{ t.title }}</strong><small>{{ t.artist }}</small></span>
              </button>
            </div>
            <label
              v-else
              class="music-device"
            >
              <input
                type="file"
                accept="audio/*"
                @change="pickDeviceAudio"
              >
              <span>{{ selectedAudio?.file ? selectedAudio.file.name : 'Choose an audio file' }}</span>
            </label>
            <AudioTrimmer
              v-if="selectedAudio"
              :key="selectedAudio.url"
              :default-audio-url="selectedAudio.url"
              :source-type="selectedAudio.file ? 'custom-device' : 'royalty-free'"
              @on-trim-change="trim = $event"
            />
          </div>
          <input
            ref="fileInputRef"
            type="file"
            :accept="POST_MEDIA_ACCEPT"
            class="file-input"
            @change="handleMediaSelect"
          >

          <div class="settings-section">
            <div class="setting-group">
              <label class="setting-label">{{ $t('ui.who_can_see_this_39bd', 'Who can see this') }}</label>
              <div class="privacy-options">
                <button
                  v-for="option in privacyOptions"
                  :key="option.value"
                  class="privacy-btn"
                  :class="{ active: selectedPrivacy === option.value }"
                  @click="selectPrivacy(option.value)"
                >
                  <span>{{ option.icon }}</span><span>{{ option.label }}</span>
                </button>
              </div>
            </div>
            <div class="setting-group">
              <label class="setting-label">{{ $t('ui.language_89b8', 'Language') }}</label>
              <select
                v-model="languageTag"
                class="schedule-input"
              >
                <option value="">
                  {{ $t('ui.auto_detect_7dbc', 'Auto-detect') }}
                </option>
                <option :value="NO_LANGUAGE.code">
                  {{ NO_LANGUAGE.name }}
                </option>
                <optgroup :label="$t('ui.core_languages_4d7e', 'Core languages')">
                  <option
                    v-for="l in CORE_LANGUAGES"
                    :key="l.code"
                    :value="l.code"
                  >
                    {{ l.name }}
                  </option>
                </optgroup>
                <optgroup :label="$t('ui.more_languages_48e1', 'More languages')">
                  <option
                    v-for="l in OFFICIAL_LANGUAGES"
                    :key="l.code"
                    :value="l.code"
                  >
                    {{ l.name }}
                  </option>
                </optgroup>
              </select>
            </div>
            <div class="setting-group">
              <label class="setting-label">{{ $t('ui.scheduling_options_2a39', 'Scheduling options') }}</label>
              <div class="schedule-mode">
                <label class="option-checkbox"><input
                  v-model="scheduleMode"
                  type="radio"
                  value="now"
                > <span>{{ $t('ui.publish_now_18ad', 'Publish now') }}</span></label>
                <label class="option-checkbox"><input
                  v-model="scheduleMode"
                  type="radio"
                  value="later"
                > <span>{{ $t('ui.schedule_for_later_69ba', 'Schedule for later') }}</span></label>
              </div>
              <template v-if="scheduleMode === 'later'">
                <div class="schedule-presets">
                  <button
                    v-for="pr in schedulePresets"
                    :key="pr.label"
                    type="button"
                    class="schedule-chip"
                    @click="applyPreset(pr.at)"
                  >
                    {{ pr.label }}
                  </button>
                </div>
                <div class="schedule-dt">
                  <input
                    v-model="scheduleDate"
                    type="date"
                    class="schedule-input"
                    :min="minScheduleParts.date"
                    :aria-label="$t('ui.date_eb9a', 'Date')"
                  >
                  <input
                    v-model="scheduleTime"
                    type="time"
                    class="schedule-input"
                    :aria-label="$t('ui.time_6c82', 'Time')"
                  >
                </div>
                <p class="schedule-hint">
                  {{ scheduleAt ? `Will publish ${formatScheduleWhen(scheduleAt)}` : 'Pick a date and time at least 10 minutes from now.' }} · {{ tzLabel }}
                </p>
              </template>
              <details
                class="schedule-queue"
                @toggle="queue?.load()"
              >
                <summary class="schedule-hint">
                  {{ $t('ui.scheduled_posts_030f', 'Scheduled posts') }}
                </summary>
                <PostsScheduledQueue
                  ref="queue"
                  :empty-text="$t('ui.you_have_no_scheduled_posts_afce', 'You have no scheduled posts.')"
                />
              </details>
            </div>
            <div class="setting-group">
              <label class="setting-label">{{ $t('ui.options_6bf5', 'Options') }}</label>
              <div class="options-list">
                <label class="option-checkbox"><input
                  v-model="allowComments"
                  type="checkbox"
                > <span>{{ $t('ui.allow_comments_4d90', 'Allow comments') }}</span></label>
                <label class="option-checkbox"><input
                  v-model="allowSharing"
                  type="checkbox"
                > <span>{{ $t('ui.allow_sharing_9392', 'Allow sharing') }}</span></label>
              </div>
            </div>
          </div>

          <p
            v-if="errorMessage"
            class="publish-error"
          >
            {{ errorMessage }}
          </p>
          <p
            v-if="successMessage"
            class="publish-success"
          >
            {{ successMessage }}
          </p>

          <div class="action-section">
            <button
              class="btn btn-secondary"
              @click="saveDraft"
            >
              {{ $t('ui.save_draft_4f25', 'Save draft') }}
            </button>
            <button
              class="btn btn-primary"
              :disabled="(!postContent.trim() && !mediaItems.length) || publishing || (scheduleMode === 'later' && !scheduleAt)"
              @click="publishPost"
            >
              {{ mixing ? 'Adding music...' : publishing ? (scheduleMode === 'later' ? 'Scheduling...' : 'Publishing...') : (scheduleMode === 'later' ? 'Schedule' : 'Publish') }}
            </button>
          </div>
        </section>

        <aside class="preview-sidebar">
          <h3 class="sidebar-title">
            {{ $t('ui.preview_f1fb', 'Preview') }}
          </h3>
          <div class="preview-card">
            <p>{{ postContent || 'Your post will appear here...' }}</p>
          </div>
        </aside>
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { QUOTE_BACKGROUNDS, QUOTE_MAX_CHARS } from '~/shared/post-style'
import { normalizeMediaFile, refreshDeviceMedia } from '~/utils/media-normalize'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { formatScheduleWhen, localPartsToIso, minScheduleAt, scheduleTimeZoneLabel, toLocalParts } from '~/utils/schedule'
import { CORE_LANGUAGES, NO_LANGUAGE, OFFICIAL_LANGUAGES } from '~/shared/languages'
import { useRoute, useRouter } from 'vue-router'
import { useUserStore } from '~/stores/user'
import { usePostsStore } from '~/stores/posts'
import { useFileUpload } from '~/composables/use-file-upload'
import { withRetry } from '~/utils/retry'
import AudioTrimmer, { type TrimChange } from '~/components/AudioTrimmer.vue'
import {
  POST_MEDIA_ACCEPT,
  POST_MEDIA_MAX_ITEMS,
  POST_VIDEO_MAX_BYTES,
  isPostVideoMime,
  validatePostMediaFile
} from '~/utils/post-media'

interface CatalogTrack { id: string, title: string, artist: string, duration: number, artwork: string | null, stream_url: string }
interface SelectedAudio { url: string, id?: string, file?: File, soundId?: string }
interface ViorpSound { id: string, title: string, artist: string, artwork: string | null, duration: number, preview_url: string }

interface ComposerMedia {
  file: File
  previewUrl: string
  isVideo: boolean
}

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()
const postsStore = usePostsStore()

const { uploading, progressPercentage, uploadFile, error: uploadError } = useFileUpload()

const userAvatar = computed(() => userStore.userAvatar)
const userName = computed(() => userStore.userDisplayName || 'User')
const userHandle = computed(() => userStore.profile?.username || 'user')
const userInitials = computed(() => userStore.userInitials)
const videoLimitMb = Math.round(POST_VIDEO_MAX_BYTES / 1024 / 1024)

const postContent = computed({
  get: () => postsStore.draft.content,
  set: (val: string) => postsStore.updateDraft({ content: val })
})

const selectedPrivacy = computed(() => postsStore.draft.privacy)
const scheduleMode = ref<'now' | 'later'>('now')
const scheduleDate = ref('')
const scheduleTime = ref('')
const scheduleAt = computed(() => scheduleMode.value === 'later' ? localPartsToIso(scheduleDate.value, scheduleTime.value) : '')
const tzLabel = scheduleTimeZoneLabel()
const queue = ref<{ load: () => Promise<void> } | null>(null)
const minScheduleParts = computed(() => toLocalParts(minScheduleAt()))
const at = (days: number, h: number) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, 0, 0, 0); return d }
const schedulePresets = computed(() => [
  { label: 'In 1 hour', at: new Date(Math.ceil((Date.now() + 3_600_000) / 900_000) * 900_000) },
  ...(new Date().getHours() < 17 ? [{ label: 'Today 6:00 PM', at: at(0, 18) }] : []),
  { label: 'Tomorrow 9:00 AM', at: at(1, 9) },
  { label: 'Tomorrow 6:00 PM', at: at(1, 18) }
])
const applyPreset = (d: Date) => { const p = toLocalParts(d); scheduleDate.value = p.date; scheduleTime.value = p.time }
watch(scheduleMode, (m) => { if (m === 'later' && !scheduleDate.value) applyPreset(schedulePresets.value[0]!.at) })
const languageTag = ref('')
const allowComments = computed({
  get: () => postsStore.draft.allowComments,
  set: (val: boolean) => postsStore.updateDraft({ allowComments: val })
})

const allowSharing = computed({
  get: () => postsStore.draft.allowSharing,
  set: (val: boolean) => postsStore.updateDraft({ allowSharing: val })
})

const mediaItems = ref<ComposerMedia[]>([])
const quoteBg = ref('')
const quoteActive = computed(() => !!quoteBg.value && !mediaItems.value.length && postContent.value.trim().length <= QUOTE_MAX_CHARS)
const publishing = ref(false)
const fileInputRef = ref<HTMLInputElement | null>(null)
const successMessage = ref('')
const errorMessage = ref('')

const privacyOptions = [
  { value: 'public', icon: '🌍', label: 'Public' },
  { value: 'friends', icon: '👥', label: 'Friends' },
  { value: 'private', icon: '🔒', label: 'Only me' }
]

const goBack = () => router.back()
const triggerFileInput = async () => { await refreshDeviceMedia(); fileInputRef.value?.click() }
const selectPrivacy = (val: string) => postsStore.updateDraft({ privacy: val })

const handleMediaSelect = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0]
  input.value = ''
  if (!picked) return
  let file: File
  try { file = await normalizeMediaFile(picked) } catch { errorMessage.value = 'This photo format could not be converted. Try a JPEG or PNG.'; return }

  const invalid = validatePostMediaFile(file)
  if (invalid) {
    errorMessage.value = invalid
    return
  }
  if (mediaItems.value.length >= POST_MEDIA_MAX_ITEMS) {
    errorMessage.value = `A post can hold at most ${POST_MEDIA_MAX_ITEMS} media items`
    return
  }

  errorMessage.value = ''
  mediaItems.value.push({
    file,
    previewUrl: URL.createObjectURL(file),
    isVideo: isPostVideoMime(file.type)
  })
}

const showMusic = ref(false)
const musicTab = ref<'catalog' | 'device' | 'viorp'>('catalog')
const sounds = ref<ViorpSound[]>([])
const soundsLoaded = ref(false)
const soundTitleId = ref<string | null>(null)
const musicQuery = ref('')
const tracks = ref<CatalogTrack[]>([])
const tracksError = ref('')
const selectedAudio = ref<SelectedAudio | null>(null)
const trim = ref<TrimChange | null>(null)
const mixing = ref(false)

const loadTracks = async () => {
  tracksError.value = ''
  try {
    tracks.value = (await $fetch<{ tracks: CatalogTrack[] }>('/api/audio/tracks', { query: { q: musicQuery.value || undefined } })).tracks
  } catch {
    tracksError.value = 'Music catalog is unavailable right now'
  }
}

const openMusic = () => {
  showMusic.value = true
  if (!tracks.value.length) void loadTracks()
}

const releaseAudio = () => {
  if (selectedAudio.value?.file) URL.revokeObjectURL(selectedAudio.value.url)
  selectedAudio.value = null
  trim.value = null
}

const loadSounds = async () => {
  try {
    sounds.value = (await $fetch<{ sounds: ViorpSound[] }>('/api/cinema/sounds', { query: { q: musicQuery.value || undefined } })).sounds
  } catch {
    sounds.value = []
  } finally {
    soundsLoaded.value = true
  }
}

const openSounds = () => {
  musicTab.value = 'viorp'
  if (!soundsLoaded.value) void loadSounds()
}

const pickSound = (sound: ViorpSound) => {
  releaseAudio()
  selectedAudio.value = { url: sound.preview_url, soundId: sound.id }
}

const pickTrack = (track: CatalogTrack) => {
  releaseAudio()
  selectedAudio.value = { url: track.stream_url, id: track.id }
}

const pickDeviceAudio = (event: Event) => {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  releaseAudio()
  selectedAudio.value = { url: URL.createObjectURL(file), file }
}

const clearMusic = () => {
  releaseAudio()
  showMusic.value = false
}

/** Server-side mix so mobile browsers never run ffmpeg; returns the new MP4. */
const mixAudio = async (mediaUrl: string): Promise<{ url: string, type: string }> => {
  const form = new FormData()
  form.append('media_url', mediaUrl)
  form.append('start', String(trim.value?.startTime ?? 0))
  form.append('duration', String(trim.value?.duration ?? 15))
  if (selectedAudio.value?.file) form.append('audio', selectedAudio.value.file, selectedAudio.value.file.name)
  else if (selectedAudio.value?.soundId) form.append('sound_id', selectedAudio.value.soundId)
  else if (selectedAudio.value?.id) form.append('audius_id', selectedAudio.value.id)
  const mixed = await $fetch<{ url: string, type: string, sound_title_id?: string | null }>('/api/media/mix', { method: 'POST', body: form })
  soundTitleId.value = mixed.sound_title_id ?? null
  return { url: mixed.url, type: mixed.type }
}

const removeMedia = (index: number) => {
  if (mediaItems.value.length <= 2) clearMusic()
  const [removed] = mediaItems.value.splice(index, 1)
  if (removed) URL.revokeObjectURL(removed.previewUrl)
}

const clearMedia = () => {
  clearMusic()
  mediaItems.value.forEach(item => URL.revokeObjectURL(item.previewUrl))
  mediaItems.value = []
}

const publishPost = async () => {
  if (!postContent.value.trim() && !mediaItems.value.length) return

  publishing.value = true
  errorMessage.value = ''
  try {
    const hashtags = Array.from(
      new Set((postContent.value.match(/#[\p{L}0-9_]+/gu) || []).map(tag => tag.slice(1).toLowerCase()))
    )

    const media: Array<{ url: string, type: string }> = []
    for (const item of mediaItems.value) {
      const uploaded = await uploadFile(item.file, 'posts', { optimize: !item.isVideo })
      if (!uploaded) throw new Error(uploadError.value || 'We could not upload your media. Please try again.')
      media.push({ url: uploaded.url, type: item.file.type })
    }

    if (media.length === 1 && media[0] && selectedAudio.value && trim.value) {
      mixing.value = true
      try {
        media[0] = await mixAudio(media[0].url)
      } catch {
        throw new Error('Could not add music to your post. Remove the music or try again.')
      } finally {
        mixing.value = false
      }
    }

    // One id per publish: a retry after a dropped response returns the same post instead of a duplicate.
    const clientId = typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0]! & (15 >> (+c / 4)))).toString(16))
    const body = {
      clientId,
      content: postContent.value.trim(),
      privacy: selectedPrivacy.value,
      tags: hashtags,
      media,
      style: quoteActive.value ? { type: 'quote', bg: quoteBg.value } : undefined,
      scheduledAt: scheduleAt.value || undefined,
      languageTag: languageTag.value || undefined,
      soundTitleId: selectedAudio.value?.soundId && soundTitleId.value ? soundTitleId.value : undefined
    }
    const response = await withRetry(() => $fetch<{ success: boolean, data?: { id: string } }>('/api/posts/create', { method: 'POST', body }))

    if (!response?.data) throw new Error('Your post could not be published. Please try again.')

    postsStore.clearDraft()
    clearMedia()
    postContent.value = ''
    quoteBg.value = ''
    publishing.value = false
    if (scheduleAt.value) {
      successMessage.value = `Scheduled — it will publish ${formatScheduleWhen(scheduleAt.value)}.`
      scheduleMode.value = 'now'
      scheduleDate.value = ''
      scheduleTime.value = ''
      await queue.value?.load()
      return
    }
    // Navigation can wait on the feed's data; the composer must not keep spinning meanwhile.
    void router.push({ path: '/feed', query: { posted: response.data.id } })
  } catch (e) {
    // Server/database details never reach the composer; the user gets a plain message.
    errorMessage.value =
      e instanceof Error && !/\b(supabase|postgres|sql|fetch failed|\d{3} )\b/i.test(e.message)
        ? e.message
        : 'Your post could not be published. Please try again.'
  } finally {
    publishing.value = false
  }
}

const saveDraft = () => {
  postsStore.updateDraft({ saved_at: new Date().toISOString() })
  successMessage.value = 'Draft saved'
  setTimeout(() => { successMessage.value = '' }, 3000)
}

onMounted(async () => {
  postsStore.loadDraft()
  // "Use this sound" from a music video: preselect it; it applies once a photo or video is added.
  const soundParam = String(route.query.sound ?? '')
  if (/^[0-9a-f-]{36}$/i.test(soundParam)) {
    const found = await $fetch<{ sounds: ViorpSound[] }>('/api/cinema/sounds', { query: { id: soundParam } }).catch(() => ({ sounds: [] }))
    if (found.sounds[0]) {
      sounds.value = found.sounds
      soundsLoaded.value = true
      musicTab.value = 'viorp'
      showMusic.value = true
      pickSound(found.sounds[0])
    }
  }
  if (!userStore.profile) await userStore.fetchProfile()
})

onBeforeUnmount(clearMedia)
</script>

<style scoped>
.create-post-page {
  min-height: 100vh;
  background: var(--bg-app, #121827);
  color: var(--text-primary, #f0fffb);
  padding-bottom: 2rem;
}

.page-header {
  position: sticky;
  top: 0;
  z-index: 20;
  background: var(--bg-card, #0a0f1e);
  border-bottom: 1px solid var(--color-dark-grey, #1f2937);
  padding: 0.85rem 1rem;
}

.header-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  max-width: 1100px;
  margin: 0 auto;
}

.page-title { margin: 0; font-size: 1.05rem; }
.header-spacer { width: 60px; }

.back-btn {
  background: none;
  border: none;
  color: inherit;
  cursor: pointer;
  font-size: 0.9rem;
}

.create-post-container {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 1.5rem;
  max-width: 1100px;
  margin: 1.5rem auto 0;
  padding: 0 1rem;
}

.form-section,
.preview-card {
  background: var(--bg-card, #0a0f1e);
  border: 1px solid var(--color-dark-grey, #1f2937);
  border-radius: var(--radius-md, 16px);
  padding: 1rem;
}

.composer-head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.85rem;
}

.user-avatar,
.user-avatar-placeholder {
  width: 44px;
  height: 44px;
  border-radius: 9999px;
  object-fit: cover;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--color-dark-grey, #1f2937);
}

.user-details h2 { margin: 0; font-size: 0.95rem; }
.user-handle { margin: 0; font-size: 0.8rem; opacity: 0.65; }

.post-editor {
  width: 100%;
  padding: 0.85rem;
  border-radius: var(--radius-sm, 8px);
  border: 1px solid var(--color-dark-grey, #1f2937);
  background: var(--color-charcoal, #121827);
  color: inherit;
  font: inherit;
  resize: vertical;
}

.editor-footer {
  display: flex;
  justify-content: flex-end;
  font-size: 0.75rem;
  opacity: 0.6;
  margin-top: 0.25rem;
}

.char-warning { color: var(--color-solar-gold, #ffc857); opacity: 1; }

.media-preview-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 0.5rem;
  margin-top: 0.75rem;
}

.media-preview {
  position: relative;
  border-radius: var(--radius-sm, 8px);
  overflow: hidden;
  background: #000;
}

.media-preview img,
.media-preview video {
  width: 100%;
  height: 150px;
  object-fit: cover;
  display: block;
}

.remove-media-btn {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 26px;
  height: 26px;
  border: none;
  border-radius: 9999px;
  background: rgba(10, 15, 30, 0.8);
  color: #fff;
  cursor: pointer;
}

.progress-bar {
  height: 4px;
  margin-top: 0.75rem;
  border-radius: 9999px;
  background: var(--color-dark-grey, #1f2937);
  overflow: hidden;
}

.progress-fill { height: 100%; background: var(--accent, #6fffd4); transition: width 0.2s; }

.upload-buttons {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-top: 0.85rem;
  flex-wrap: wrap;
}

.upload-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.45rem 0.9rem;
  border-radius: 9999px;
  border: 1px solid var(--color-dark-grey, #1f2937);
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 0.85rem;
}

.upload-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.upload-hint { font-size: 0.75rem; opacity: 0.6; }
.file-input { display: none; }

.settings-section { margin-top: 1.25rem; display: grid; gap: 1rem; }
.setting-label { display: block; font-size: 0.8rem; opacity: 0.7; margin-bottom: 0.4rem; }

.privacy-options { display: flex; gap: 0.5rem; flex-wrap: wrap; }

.privacy-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.45rem 0.85rem;
  border-radius: 9999px;
  border: 1px solid var(--color-dark-grey, #1f2937);
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 0.85rem;
}

.privacy-btn.active {
  background: var(--accent, #6fffd4);
  color: var(--text-on-accent, #0a0f1e);
  border-color: transparent;
}

.options-list { display: flex; gap: 1rem; flex-wrap: wrap; font-size: 0.85rem; }
.option-checkbox { display: inline-flex; align-items: center; gap: 0.35rem; }

.publish-error { color: var(--color-error, #ff2e88); margin: 0.75rem 0 0; font-size: 0.85rem; }
.publish-success { color: var(--accent, #6fffd4); margin: 0.75rem 0 0; font-size: 0.85rem; }

.action-section { display: flex; justify-content: flex-end; gap: 0.75rem; margin-top: 1.25rem; }

.btn {
  padding: 0.55rem 1.2rem;
  border-radius: 9999px;
  cursor: pointer;
  font-weight: 600;
  font-size: 0.9rem;
  border: 1px solid var(--color-dark-grey, #1f2937);
  background: transparent;
  color: inherit;
}

.btn-primary {
  background: var(--accent, #6fffd4);
  color: var(--text-on-accent, #0a0f1e);
  border-color: transparent;
}

.btn:disabled { opacity: 0.5; cursor: not-allowed; }

.sidebar-title { font-size: 0.9rem; margin: 0 0 0.5rem; opacity: 0.8; }
.preview-card p { margin: 0; white-space: pre-wrap; font-size: 0.9rem; }

@media (max-width: 1024px) {
  .create-post-container { grid-template-columns: 1fr; }
  .preview-sidebar { display: none; }
}
.music-panel { display: flex; flex-direction: column; gap: 8px; margin: 10px 0; }
.music-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
.music-tabs button { background: #1e293b; border: 1px solid #334155; color: #cbd5e1; border-radius: 999px; padding: 0.3rem 0.8rem; font-size: 0.8rem; }
.music-tabs button.on { background: #2563eb; color: #fff; border-color: #2563eb; }
.music-tabs .music-close { margin-left: auto; color: #f87171; }
.music-catalog { display: flex; flex-direction: column; gap: 4px; max-height: 220px; overflow-y: auto; }
.music-search { background: #0f172a; border: 1px solid #334155; border-radius: 8px; color: #fff; padding: 8px 10px; }
.music-track { display: flex; align-items: center; gap: 10px; background: none; border: none; color: #e2e8f0; text-align: left; padding: 6px; border-radius: 8px; min-height: 48px; }
.music-track.on, .music-track:hover { background: #1e293b; }
.music-track img { width: 36px; height: 36px; border-radius: 6px; object-fit: cover; flex-shrink: 0; }
.music-track span { display: flex; flex-direction: column; min-width: 0; }
.music-track small { color: #94a3b8; }
.music-device { display: flex; flex-direction: column; gap: 6px; color: #cbd5e1; font-size: 0.85rem; }
.schedule-input { width: 100%; padding: 8px 10px; border-radius: 10px; background: rgba(15, 23, 42, 0.8); border: 1px solid #334155; color: #f8fafc; font-size: 16px; color-scheme: dark; }
.schedule-hint { margin-top: 6px; font-size: 12px; color: #94a3b8; }
.schedule-clear { color: #6fffd4; text-decoration: underline; }
.schedule-queue { margin-top: 10px; }
.schedule-queue summary { cursor: pointer; margin-bottom: 8px; }
.schedule-mode { display: flex; gap: 16px; flex-wrap: wrap; margin-bottom: 8px; }
.schedule-presets { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
.schedule-chip { font-size: 12px; padding: 5px 10px; border-radius: 999px; border: 1px solid #475569; color: #e2e8f0; }
.schedule-dt { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.quote-picker { display: flex; flex-wrap: wrap; gap: 0.45rem; margin: 0.5rem 0; }
.quote-swatch { width: 32px; height: 32px; border-radius: 8px; border: 2px solid transparent; cursor: pointer; padding: 0; }
.quote-swatch.plain { background: #f1f5f9; color: #334155; font-weight: 700; font-size: 0.8rem; }
.quote-swatch.on { border-color: #6366f1; box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.35); }
.quote-preview { display: flex; align-items: center; justify-content: center; min-height: 200px; padding: 1.25rem; border-radius: 14px; text-align: center; margin-bottom: 0.5rem; }
.quote-preview p { margin: 0; color: #fff; font-size: 1.35rem; font-weight: 800; line-height: 1.35; white-space: pre-wrap; overflow-wrap: anywhere; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.35); }
</style>
