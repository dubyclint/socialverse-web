<template>
  <div class="cin">
    <div class="cin-bar">
      <input
        v-model="q"
        class="cin-search"
        type="search"
        :placeholder="kind === 'movie' ? tr('search_movies', 'Search title, actor, genre') : tr('search_music', 'Search song, artist, genre')"
        @keyup.enter="load"
      >
      <button
        class="cin-btn"
        type="button"
        @click="studioOpen = true"
      >
        {{ tr('studio', 'Upload & studio') }}
      </button>
    </div>
    <div class="cin-chips">
      <button
        v-for="a in ACCESS"
        :key="a.key"
        type="button"
        :class="{ on: access === a.key }"
        @click="access = a.key; load()"
      >
        {{ tr('access_' + (a.key || 'all'), a.label) }}
      </button>
      <select
        v-if="genres.length"
        v-model="genre"
        @change="load"
      >
        <option value="">
          {{ tr('all_genres', 'All genres') }}
        </option><option
          v-for="g in genres"
          :key="g"
          :value="g"
        >
          {{ g }}
        </option>
      </select>
      <select
        v-if="languages.length"
        v-model="language"
        @change="load"
      >
        <option value="">
          {{ tr('all_languages', 'All languages') }}
        </option><option
          v-for="l in languages"
          :key="l"
          :value="l"
        >
          {{ l }}
        </option>
      </select>
    </div>
    <p
      v-if="loading"
      class="cin-state"
    >
      {{ tr('loading', 'Loading…') }}
    </p>
    <p
      v-else-if="error"
      class="cin-state"
    >
      {{ error }}
    </p>
    <template v-else-if="results">
      <p
        v-if="!results.length"
        class="cin-state"
      >
        {{ tr('no_results', 'Nothing matches yet.') }}
      </p>
      <div class="cin-grid">
        <button
          v-for="t in results"
          :key="t.id"
          type="button"
          class="cin-card"
          @click="open(t.id)"
        >
          <CinemaPoster :t="t" />
        </button>
      </div>
    </template>
    <template v-else>
      <p
        v-if="!rows.length"
        class="cin-state"
      >
        {{ kind === 'movie' ? tr('empty_movies', 'No movies yet. Verified creators can upload from Upload & studio.') : tr('empty_music', 'No music videos yet. Verified creators can upload from Upload & studio.') }}
      </p>
      <section
        v-for="r in rows"
        :key="r.key"
        class="cin-row"
      >
        <h3>{{ tr('row_' + r.key, r.title) }}</h3>
        <div class="cin-strip">
          <button
            v-for="t in r.items"
            :key="t.id"
            type="button"
            class="cin-card"
            @click="open(t.id)"
          >
            <CinemaPoster :t="t" />
          </button>
        </div>
      </section>
    </template>

    <div
      v-if="detail"
      class="cin-sheet"
      @click.self="close"
    >
      <div class="cin-panel">
        <button
          class="cin-x"
          type="button"
          :aria-label="tr('close', 'Close')"
          @click="close"
        >
          ✕
        </button>
        <div
          v-if="adShowing && detail.ad"
          class="cin-ad"
        >
          <small>{{ tr('sponsored', 'Sponsored') }} · {{ detail.ad.advertiser?.name }}</small>
          <video
            v-if="detail.ad.media?.[0]?.type === 'video'"
            :src="detail.ad.media[0].url"
            autoplay
            muted
            playsinline
          />
          <img
            v-else-if="detail.ad.media?.[0]"
            :src="detail.ad.media[0].url"
            alt=""
          >
          <b>{{ detail.ad.title }}</b>
          <button
            type="button"
            class="cin-btn"
            :disabled="adLeft > 0"
            @click="adShowing = false; startPlay()"
          >
            {{ adLeft > 0 ? tr('skip_in', 'Skip in') + ' ' + adLeft : tr('skip_ad', 'Skip ad') }}
          </button>
        </div>
        <div
          v-else-if="playing && detail.playUrl"
          class="cin-player"
          :class="{ audio: audioOnly }"
        >
          <video
            ref="player"
            controls
            playsinline
            autoplay
            :poster="detail.title.poster_url || undefined"
            @loadedmetadata="resume"
            @timeupdate="onTime"
            @ended="onEnded"
            @play="onPlay"
            @pause="onPause"
          />
          <button
            v-if="detail.title.kind === 'music'"
            type="button"
            class="cin-btn"
            @click="audioOnly = !audioOnly"
          >
            {{ audioOnly ? tr('show_video', 'Show video') : tr('audio_only', 'Audio only') }}
          </button>
          <label
            v-if="levels.length > 1"
            class="cin-quality"
          >{{ tr('quality', 'Quality') }}
            <select
              v-model.number="quality"
              @change="setQuality"
            >
              <option :value="-1">{{ tr('quality_auto', 'Auto') }}</option>
              <option
                v-for="(l, i) in levels"
                :key="l"
                :value="i"
              >{{ l }}</option>
            </select>
          </label>
        </div>
        <img
          v-else-if="detail.title.poster_url"
          :src="detail.title.poster_url"
          class="cin-hero"
          alt=""
        >
        <h2>{{ detail.title.title }}</h2>
        <p class="cin-meta">
          <span v-if="detail.title.credits">{{ detail.title.credits }} · </span>
          <span>{{ detail.title.genres.join(', ') }}</span>
          <span v-if="detail.title.language"> · {{ detail.title.language }}</span>
          <span v-if="detail.title.age_rating !== 'all'"> · {{ detail.title.age_rating }}+</span>
          <span v-if="detail.title.duration_s"> · {{ Math.round(detail.title.duration_s / 60) }} min</span>
        </p>
        <p
          v-if="detail.creator"
          class="cin-meta"
        >
          {{ tr('by', 'By') }} @{{ detail.creator.username }}
        </p>
        <p
          v-if="detail.title.auto_free_at && detail.access !== 'free'"
          class="cin-meta"
        >
          {{ tr('free_from', 'Free from') }} {{ new Date(detail.title.auto_free_at).toLocaleDateString() }}
        </p>
        <div class="cin-actions">
          <button
            v-if="detail.entitled"
            type="button"
            class="cin-primary"
            @click="play"
          >
            {{ detail.position_s > 10 ? tr('resume', 'Resume') : tr('play', 'Play') }}
          </button>
          <button
            v-else-if="detail.reason === 'signin'"
            type="button"
            class="cin-primary"
            @click="navigateTo('/signin?redirect=/veep?tab=' + (kind === 'movie' ? 'movies' : 'music'))"
          >
            {{ tr('signin_to_watch', 'Sign in to watch') }}
          </button>
          <button
            v-else-if="detail.reason === 'locked'"
            type="button"
            class="cin-primary"
            :disabled="busy"
            @click="unlock"
          >
            {{ tr('unlock_for', 'Unlock for') }} {{ detail.title.price_pew }} PEW
          </button>
          <button
            v-else-if="detail.reason === 'subscribe'"
            type="button"
            class="cin-primary"
            :disabled="busy"
            @click="subscribe"
          >
            {{ tr('subscribe_for', 'Subscribe') }} · {{ detail.subscription_price_pew }} PEW / 30 {{ tr('days', 'days') }}
          </button>
          <button
            type="button"
            class="cin-btn"
            :disabled="liked"
            @click="track('like'); liked = true"
          >
            ♥ {{ detail.title.likes + (liked ? 1 : 0) }}
          </button>
          <button
            type="button"
            class="cin-btn"
            @click="share"
          >
            ↗ {{ tr('share', 'Share') }}
          </button>
          <button
            v-if="detail.title.sound_reusable"
            type="button"
            class="cin-btn"
            @click="useSound"
          >
            ♪ {{ tr('use_sound', 'Use this sound') }}
          </button>
          <button
            type="button"
            class="cin-btn"
            @click="claimOpen = !claimOpen"
          >
            {{ tr('report_copyright', 'Copyright claim') }}
          </button>
        </div>
        <p
          v-if="msg"
          class="cin-msg"
        >
          {{ msg }}
        </p>
        <form
          v-if="claimOpen"
          class="cin-claim"
          @submit.prevent="claim"
        >
          <textarea
            v-model="claimReason"
            rows="3"
            :placeholder="tr('claim_reason', 'Which work of yours is this, and how do you own it?')"
          />
          <input
            v-model="claimEvidence"
            required
            type="url"
            :placeholder="tr('claim_evidence', 'Link to proof (https://…)')"
          >
          <button
            class="cin-primary"
            :disabled="busy"
          >
            {{ tr('send_claim', 'Send claim') }}
          </button>
        </form>
        <p
          v-if="detail.title.description"
          class="cin-desc"
        >
          {{ detail.title.description }}
        </p>
      </div>
    </div>
    <VeepCinemaStudio
      v-if="studioOpen"
      :kind="kind"
      @close="studioOpen = false"
    />
  </div>
</template>

<script setup lang="ts">
import { defineComponent, h } from 'vue'
import VeepCinemaStudio from '~/components/veep/cinema-studio.vue'

type Title = { id: string, kind: 'movie' | 'music', title: string, description: string | null, credits: string | null, genres: string[], language: string | null, age_rating: string, duration_s: number | null, poster_url: string | null, access: 'free' | 'subscription' | 'paid', price_pew: number, auto_free_at: string | null, likes: number, position_s?: number }
type Ad = { id: string, title: string, advertiser?: { name: string }, media?: { url: string, type: 'video' | 'image' }[] }
type Detail = { title: Title & { status: string, sound_reusable?: boolean }, creator: { username: string } | null, access: string, entitled: boolean, reason: string, playUrl: string | null, hlsUrl?: string | null, position_s: number, subscription_price_pew: number, ad: Ad | null }

const props = defineProps<{ kind: 'movie' | 'music' }>()
const { $t } = useNuxtApp()
const tr = (k: string, fallback: string) => String($t(`cinema.${k}`, fallback))

const CinemaPoster = defineComponent({
  props: { t: { type: Object as () => Title, required: true } },
  setup: p => () => h('div', { class: 'cin-poster' }, [
    p.t.poster_url ? h('img', { src: p.t.poster_url, alt: '', loading: 'lazy' }) : h('div', { class: 'cin-noposter' }, p.t.title.slice(0, 1)),
    h('span', { class: ['cin-badge', p.t.access] }, p.t.access === 'free' ? tr('badge_free', 'Free') : p.t.access === 'paid' ? `${p.t.price_pew} PEW` : tr('badge_sub', 'Subscription')),
    h('b', p.t.title)
  ])
})

const ACCESS = [{ key: '', label: 'All' }, { key: 'free', label: 'Free' }, { key: 'subscription', label: 'Subscription' }, { key: 'paid', label: 'Pay to unlock' }]
const q = ref(''); const access = ref(''); const genre = ref(''); const language = ref('')
const rows = ref<{ key: string, title: string, items: Title[] }[]>([])
const results = ref<Title[] | null>(null)
const genres = ref<string[]>([]); const languages = ref<string[]>([])
const loading = ref(false); const error = ref(''); const busy = ref(false); const msg = ref('')
const detail = ref<Detail | null>(null)
const playing = ref(false); const audioOnly = ref(false); const liked = ref(false)
const adShowing = ref(false); const adLeft = ref(0)
const claimOpen = ref(false); const claimReason = ref(''); const claimEvidence = ref('')
const studioOpen = ref(false)
const player = ref<HTMLVideoElement | null>(null)
const levels = ref<string[]>([]); const quality = ref(-1)
let hls: import('hls.js').default | null = null
let usingFallback = false
let mediaRecovered = false

type BackgroundMediaPlugin = {
  start: (o: { title: string, artist: string }) => Promise<void>
  update: (o: { playing: boolean }) => Promise<void>
  stop: () => Promise<void>
  addListener: (e: 'action', cb: (d: { action: 'play' | 'pause' | 'stop' }) => void) => Promise<{ remove: () => Promise<void> }>
}
let bgMedia: BackgroundMediaPlugin | null = null
let bgListener: { remove: () => Promise<void> } | null = null
const nativeMedia = async (): Promise<BackgroundMediaPlugin | null> => {
  if (bgMedia) return bgMedia
  const { Capacitor, registerPlugin } = await import('@capacitor/core')
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('BackgroundMedia')) return null
  bgMedia = registerPlugin<BackgroundMediaPlugin>('BackgroundMedia')
  bgListener = await bgMedia.addListener('action', ({ action }) => {
    const v = player.value
    if (!v) return
    if (action === 'play') void v.play().catch(() => {})
    else if (action === 'pause') v.pause()
    else close()
  }).catch(() => null)
  return bgMedia
}
const stopBackground = () => { void bgMedia?.stop().catch(() => {}) }

const destroyHls = () => { hls?.destroy(); hls = null; levels.value = []; quality.value = -1 }
/** Original upload, resuming where the adaptive stream stopped. */
const useOriginal = (v: HTMLVideoElement) => {
  if (usingFallback || !detail.value?.playUrl) return
  usingFallback = true
  const at = v.currentTime
  destroyHls()
  v.src = detail.value.playUrl
  if (at > 1) v.addEventListener('loadedmetadata', () => { v.currentTime = at }, { once: true })
  void v.play().catch(() => {})
}
/** Adaptive HLS (smooth switching on slow networks) when ready; the original file otherwise or on error. */
const attachSource = async (v: HTMLVideoElement) => {
  const d = detail.value
  if (!d?.playUrl) return
  usingFallback = false
  mediaRecovered = false
  destroyHls()
  v.onerror = () => { if (d.hlsUrl && v.src !== d.playUrl) useOriginal(v) }
  if (d.hlsUrl) {
    const { default: Hls } = await import('hls.js')
    if (Hls.isSupported()) {
      const h = new Hls({ capLevelToPlayerSize: true, abrEwmaDefaultEstimate: 400_000, maxBufferLength: 30, fragLoadingMaxRetry: 4, manifestLoadingMaxRetry: 2 })
      hls = h
      h.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
        levels.value = data.levels.map(l => `${l.height}p`)
        if (audioOnly.value) h.currentLevel = 0
      })
      h.on(Hls.Events.ERROR, (_e, data) => {
        if (!data.fatal) return
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !mediaRecovered) {
          mediaRecovered = true
          h.recoverMediaError()
        }
        else useOriginal(v)
      })
      h.loadSource(d.hlsUrl)
      h.attachMedia(v)
      return
    }
    if (v.canPlayType('application/vnd.apple.mpegurl')) {
      v.src = d.hlsUrl
      return
    }
  }
  v.src = d.playUrl
}
const setQuality = () => { if (hls) hls.currentLevel = quality.value }
watch(player, (v) => { if (v) void attachSource(v) })
watch(audioOnly, (on) => { if (hls && quality.value === -1) hls.currentLevel = on ? 0 : -1 })
let lastSent = 0
let adTimer: ReturnType<typeof setInterval> | undefined

const errText = (e: unknown) => (e as { data?: { statusMessage?: string }, statusMessage?: string }).data?.statusMessage || (e as { statusMessage?: string }).statusMessage || tr('error', 'Something went wrong, try again')

const load = async () => {
  loading.value = true; error.value = ''
  try {
    const r = await $fetch<{ rows: typeof rows.value, results?: Title[], genres?: string[], languages?: string[] }>('/api/cinema/catalog', {
      query: { kind: props.kind, q: q.value || undefined, access: access.value || undefined, genre: genre.value || undefined, language: language.value || undefined, lang: navigator.language?.slice(0, 2) }
    })
    rows.value = r.rows; results.value = r.results ?? null
    if (r.genres) genres.value = r.genres
    if (r.languages) languages.value = r.languages
  } catch (e) { error.value = errText(e) } finally { loading.value = false }
}

const open = async (id: string) => {
  msg.value = ''; playing.value = false; liked.value = false; claimOpen.value = false
  lastSent = 0; adShowing.value = false; adLeft.value = 0; clearInterval(adTimer)
  try { detail.value = await $fetch<Detail>(`/api/cinema/titles/${id}`) } catch (e) { error.value = errText(e) }
}
const close = () => { player.value?.pause(); destroyHls(); stopBackground(); detail.value = null; playing.value = false; lastSent = 0; adShowing.value = false; adLeft.value = 0; clearInterval(adTimer) }

const track = (event: string, seconds = 0) => {
  if (!detail.value) return
  const device = /android|iphone|ipad/i.test(navigator.userAgent) ? 'mobile' : 'desktop'
  $fetch(`/api/cinema/titles/${detail.value.title.id}/event`, { method: 'POST', body: { event, seconds, device } }).catch(() => {})
}
const startPlay = () => { playing.value = true; track('play') }
const play = () => {
  if (detail.value?.ad) {
    adShowing.value = true; adLeft.value = 5
    $fetch('/api/ads/track', { method: 'POST', body: { campaignId: detail.value.ad.id, interactionType: 'IMPRESSION', placement: 'veep' } }).catch(() => {})
    clearInterval(adTimer)
    adTimer = setInterval(() => { if (--adLeft.value <= 0) clearInterval(adTimer) }, 1000)
    return
  }
  startPlay()
}
const resume = () => { if (player.value && detail.value && detail.value.position_s > 10) player.value.currentTime = detail.value.position_s }
const onTime = () => {
  const v = player.value
  if (!v || v.currentTime - lastSent < 15) return
  lastSent = v.currentTime
  track('progress', Math.floor(v.currentTime))
}
const onEnded = () => { lastSent = 0; track('complete', Math.floor(player.value?.duration || 0)); stopBackground() }
const mediaSession = () => {
  const t = detail.value?.title
  if (!t || !('mediaSession' in navigator)) return
  navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.credits || 'Viorp', artwork: t.poster_url ? [{ src: t.poster_url, sizes: '512x512' }] : [] })
  const v = player.value
  const set = (a: MediaSessionAction, fn: MediaSessionActionHandler) => { try { navigator.mediaSession.setActionHandler(a, fn) } catch { /* unsupported action */ } }
  set('play', () => { void v?.play() })
  set('pause', () => v?.pause())
  set('seekbackward', () => { if (v) v.currentTime = Math.max(0, v.currentTime - 10) })
  set('seekforward', () => { if (v) v.currentTime += 10 })
  set('stop', () => close())
}
/** Keeps sound going after leaving the app: Android foreground media service (+ iOS audio background mode). */
const onPlay = async () => {
  mediaSession()
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing'
  const t = detail.value?.title
  const bg = await nativeMedia().catch(() => null)
  if (bg && t) await bg.start({ title: t.title, artist: t.credits || 'Viorp' }).catch(() => {})
}
const onPause = () => {
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused'
  void bgMedia?.update({ playing: false }).catch(() => {})
}
const useSound = () => { if (detail.value) navigateTo(`/posts/create?sound=${detail.value.title.id}`) }

const after = async (fn: () => Promise<unknown>, ok: string) => {
  if (!detail.value) return
  busy.value = true; msg.value = ''
  try { await fn(); msg.value = ok; await open(detail.value.title.id) } catch (e) { msg.value = errText(e) } finally { busy.value = false }
}
const unlock = () => after(() => $fetch(`/api/cinema/titles/${detail.value!.title.id}/unlock`, { method: 'POST', body: { price: detail.value!.title.price_pew } }), tr('unlocked', 'Unlocked. Enjoy!'))
const subscribe = () => after(() => $fetch('/api/cinema/subscribe', { method: 'POST', body: { price: detail.value!.subscription_price_pew } }), tr('subscribed', 'Subscribed for 30 days.'))
const claim = async () => {
  if (!detail.value) return
  busy.value = true
  try {
    await $fetch(`/api/cinema/titles/${detail.value.title.id}/claim`, { method: 'POST', body: { reason: claimReason.value, evidence_url: claimEvidence.value } })
    msg.value = tr('claim_sent', 'Claim sent. Earnings for this title are frozen until we review it.'); claimOpen.value = false
  } catch (e) { msg.value = errText(e) } finally { busy.value = false }
}
const share = async () => {
  if (!detail.value) return
  const url = `${location.origin}/veep?tab=${props.kind === 'movie' ? 'movies' : 'music'}&title=${detail.value.title.id}`
  track('share')
  try { if (navigator.share) await navigator.share({ title: detail.value.title.title, url }); else await navigator.clipboard.writeText(url); msg.value = tr('link_ready', 'Link ready to share') } catch { /* dismissed */ }
}

watch(() => props.kind, () => { results.value = null; q.value = ''; genre.value = ''; language.value = ''; access.value = ''; load() })
onMounted(() => {
  load()
  const id = String(useRoute().query.title ?? '')
  if (id) open(id)
})
onBeforeUnmount(() => { clearInterval(adTimer); destroyHls(); stopBackground(); void bgListener?.remove() })
</script>

<style scoped>
.cin { position: absolute; inset: 0; overflow-y: auto; padding: calc(env(safe-area-inset-top) + 56px) 0 90px; background: #0b0b0f; }
.cin-bar { display: flex; gap: 8px; padding: 0 12px 8px; }
.cin-search { flex: 1; min-width: 0; background: #1f2937; color: #fff; border: 0; border-radius: 10px; padding: 8px 12px; }
.cin-btn { background: #1f2937; color: #fff; border: 0; border-radius: 10px; padding: 8px 12px; font-size: 13px; white-space: nowrap; }
.cin-btn:disabled { opacity: .5; }
.cin-primary { background: #e11d48; color: #fff; border: 0; border-radius: 10px; padding: 10px 16px; font-weight: 700; }
.cin-primary:disabled { opacity: .6; }
.cin-chips { display: flex; gap: 6px; padding: 0 12px 10px; overflow-x: auto; scrollbar-width: none; }
.cin-chips::-webkit-scrollbar { display: none; }
.cin-chips button, .cin-chips select { flex-shrink: 0; background: #1f2937; color: #ddd; border: 0; border-radius: 14px; padding: 4px 12px; font-size: 13px; }
.cin-chips button.on { background: #fff; color: #000; }
.cin-state { padding: 24px 16px; text-align: center; color: #aaa; }
.cin-row h3 { margin: 10px 12px 6px; font-size: 16px; }
.cin-strip { display: flex; gap: 8px; overflow-x: auto; padding: 0 12px; scrollbar-width: none; }
.cin-strip::-webkit-scrollbar { display: none; }
.cin-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 8px; padding: 0 12px; }
.cin-card { flex-shrink: 0; width: 124px; background: none; border: 0; padding: 0; color: #fff; text-align: left; }
.cin-grid .cin-card { width: auto; }
.cin :deep(.cin-poster) { position: relative; display: flex; flex-direction: column; gap: 4px; }
.cin :deep(.cin-poster img), .cin :deep(.cin-noposter) { width: 100%; aspect-ratio: 2 / 3; object-fit: cover; border-radius: 8px; background: #27272a; display: flex; align-items: center; justify-content: center; font-size: 32px; font-weight: 800; }
.cin :deep(.cin-poster b) { font-size: 12px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cin :deep(.cin-badge) { position: absolute; top: 6px; left: 6px; font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 6px; background: #16a34a; }
.cin :deep(.cin-badge.paid) { background: #e11d48; }
.cin :deep(.cin-badge.subscription) { background: #7c3aed; }
.cin-sheet { position: fixed; inset: 0; z-index: 60; background: rgba(0,0,0,.7); display: flex; align-items: flex-end; justify-content: center; }
.cin-panel { position: relative; width: 100%; max-width: 640px; max-height: 92vh; overflow-y: auto; background: #111114; border-radius: 16px 16px 0 0; padding: 14px 14px calc(env(safe-area-inset-bottom) + 18px); }
.cin-x { position: absolute; right: 10px; top: 8px; z-index: 2; background: rgba(0,0,0,.5); color: #fff; border: 0; border-radius: 50%; width: 32px; height: 32px; }
.cin-hero { width: 100%; max-height: 300px; object-fit: cover; border-radius: 12px; }
.cin-player video { width: 100%; max-height: 60vh; background: #000; border-radius: 12px; }
.cin-player.audio video { height: 54px; max-height: 54px; }
.cin-ad { display: flex; flex-direction: column; gap: 8px; }
.cin-ad video, .cin-ad img { width: 100%; max-height: 50vh; object-fit: contain; background: #000; border-radius: 12px; }
.cin-panel h2 { margin: 10px 0 4px; font-size: 20px; }
.cin-meta { margin: 2px 0; font-size: 13px; color: #aaa; }
.cin-actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
.cin-msg { font-size: 13px; color: #fbbf24; }
.cin-desc { font-size: 14px; color: #ddd; white-space: pre-wrap; }
.cin-claim { display: flex; flex-direction: column; gap: 8px; margin-bottom: 10px; }
.cin-claim textarea, .cin-claim input { background: #1f2937; color: #fff; border: 0; border-radius: 10px; padding: 8px; }
</style>
