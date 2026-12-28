<template>
  <div
    class="cs-sheet"
    @click.self="emit('close')"
  >
    <div class="cs-panel">
      <button
        class="cs-x"
        type="button"
        :aria-label="tr('close', 'Close')"
        @click="emit('close')"
      >
        ✕
      </button>
      <nav class="cs-tabs">
        <button
          type="button"
          :class="{ on: view === 'upload' }"
          @click="view = 'upload'"
        >
          {{ tr('upload', 'Upload') }}
        </button>
        <button
          type="button"
          :class="{ on: view === 'mine' }"
          @click="view = 'mine'; loadMine()"
        >
          {{ tr('my_titles', 'My titles & earnings') }}
        </button>
      </nav>

      <form
        v-if="view === 'upload'"
        class="cs-form"
        @submit.prevent="submit"
      >
        <p class="cs-note">
          {{ tr('gate_note', 'Uploads need completed KYC and the verified badge. Every upload is reviewed for copyright before it goes live.') }}
        </p>
        <label>{{ tr('type', 'Type') }}
          <select v-model="form.kind"><option value="movie">{{ tr('kind_movie', 'Movie / film') }}</option><option value="music">{{ tr('kind_music', 'Music video / song') }}</option></select>
        </label>
        <label>{{ tr('file', 'Video or audio file') }} <input
          type="file"
          accept="video/mp4,video/webm,video/quicktime,video/x-m4v,audio/mpeg,audio/mp4,audio/aac,audio/wav"
          required
          @change="pickFile"
        ></label>
        <label>{{ tr('poster', 'Poster / cover image') }} <input
          type="file"
          accept="image/*"
          @change="pickPoster"
        ></label>
        <label>{{ tr('title', 'Title') }} <input
          v-model="form.title"
          maxlength="160"
          required
        ></label>
        <label>{{ form.kind === 'movie' ? tr('cast', 'Director / cast') : tr('artist', 'Artist / featuring') }} <input
          v-model="form.credits"
          maxlength="300"
        ></label>
        <label>{{ tr('genres', 'Genres (comma separated)') }} <input
          v-model="form.genres"
          :placeholder="form.kind === 'movie' ? 'drama, comedy' : 'afrobeats, gospel'"
        ></label>
        <div class="cs-two">
          <label>{{ tr('language', 'Language') }} <input
            v-model="form.language"
            maxlength="8"
            placeholder="en"
          ></label>
          <label>{{ tr('country', 'Country') }} <input
            v-model="form.country"
            maxlength="2"
            placeholder="NG"
          ></label>
          <label>{{ tr('age_rating', 'Age rating') }}
            <select v-model="form.age_rating"><option value="all">{{ tr('age_all', 'All ages') }}</option><option value="13">13+</option><option value="16">16+</option><option value="18">18+</option></select>
          </label>
        </div>
        <label>{{ tr('description', 'Description') }} <textarea
          v-model="form.description"
          rows="3"
          maxlength="4000"
        /></label>

        <label>{{ tr('access', 'Who can watch') }}
          <select v-model="form.access">
            <option value="free">{{ tr('access_free_ads', 'Free (with ads)') }}</option>
            <option value="subscription">{{ tr('access_sub', 'Subscribers') }}</option>
            <option value="paid">{{ tr('access_paid', 'Pay to unlock (wallet)') }}</option>
          </select>
        </label>
        <template v-if="form.access === 'paid' && settings">
          <label>{{ tr('margin', 'Your margin on the base price') }} ({{ settings.margin_min_pct }}–{{ settings.margin_max_pct }}%)
            <input
              v-model.number="form.margin_pct"
              type="number"
              :min="settings.margin_min_pct"
              :max="settings.margin_max_pct"
            >
          </label>
          <p class="cs-note">
            {{ tr('price_is', 'Price') }}: {{ price }} PEW · {{ tr('you_get', 'you get') }} {{ settings.creator_share_pct }}% {{ tr('after_escrow', 'after a') }} {{ settings.escrow_days }}-{{ tr('day_hold', 'day copyright hold') }}
          </p>
        </template>
        <label v-if="form.access !== 'free' && settings">{{ tr('auto_free', 'Becomes free after') }}
          <select v-model.number="form.auto_free_months">
            <option :value="0">{{ tr('never', 'Never') }}</option>
            <option
              v-for="m in monthOptions"
              :key="m"
              :value="m"
            >{{ m }} {{ tr('months', 'months') }}</option>
          </select>
        </label>

        <fieldset class="cs-rights">
          <legend>{{ tr('rights', 'Copyright') }}</legend>
          <label><input
            v-model="form.rights.type"
            type="radio"
            value="own"
          > {{ tr('rights_own', 'I created this and own all rights') }}</label>
          <label><input
            v-model="form.rights.type"
            type="radio"
            value="licensed"
          > {{ tr('rights_licensed', 'I have a licence from the rights owner') }}</label>
          <label><input
            v-model="form.rights.type"
            type="radio"
            value="public_domain"
          > {{ tr('rights_pd', 'Public domain') }}</label>
          <input
            v-model="form.rights.owner"
            :placeholder="tr('rights_owner', 'Rights owner (person or company)')"
          >
          <input
            v-if="form.rights.type === 'licensed'"
            v-model="form.rights.license_ref"
            :placeholder="tr('license_ref', 'Licence or contract reference')"
          >
          <input
            v-model="form.rights.proof_url"
            type="url"
            :placeholder="tr('proof_url', 'Link to proof (https://…)')"
          >
          <input
            v-model="form.rights.code"
            :placeholder="form.kind === 'music' ? 'ISRC' : 'ISAN'"
          >
          <input
            v-model="form.rights.territories"
            :placeholder="tr('territories', 'Territories (default worldwide)')"
          >
          <label class="cs-attest"><input
            v-model="form.attest"
            type="checkbox"
          > {{ tr('attest', 'I confirm I hold the rights to publish this, and understand false claims lead to takedown, loss of earnings and account action.') }}</label>
          <label
            v-if="form.kind === 'music'"
            class="cs-attest"
          ><input
            v-model="form.allow_sound_reuse"
            type="checkbox"
          > {{ tr('allow_sound', 'Let others use this sound in their posts (15-second clips, credited to you)') }}</label>
        </fieldset>
        <progress
          v-if="progress > 0 && progress < 100"
          :value="progress"
          max="100"
        />
        <button
          class="cs-primary"
          :disabled="busy"
        >
          {{ busy ? tr('uploading', 'Uploading…') : tr('submit', 'Submit for review') }}
        </button>
        <p
          v-if="msg"
          class="cs-msg"
        >
          {{ msg }}
        </p>
      </form>

      <div
        v-else
        class="cs-mine"
      >
        <p
          v-if="!mine"
          class="cs-note"
        >
          {{ tr('loading', 'Loading…') }}
        </p>
        <template v-else>
          <div class="cs-grid">
            <div><small>{{ tr('held', 'In copyright hold') }}</small><b>{{ mine.held.toFixed(2) }} PEW</b></div>
            <div><small>{{ tr('paid_out', 'Paid to wallet') }}</small><b>{{ mine.released.toFixed(2) }} PEW</b></div>
          </div>
          <p
            v-if="mine.countries.length"
            class="cs-note"
          >
            {{ tr('top_countries', 'Top countries') }}: {{ mine.countries.map(c => `${c.key} ${c.pct}%`).join(' · ') }}
          </p>
          <p
            v-if="mine.devices.length"
            class="cs-note"
          >
            {{ tr('devices', 'Devices') }}: {{ mine.devices.map(c => `${c.key} ${c.pct}%`).join(' · ') }}
          </p>
          <p
            v-if="!mine.titles.length"
            class="cs-note"
          >
            {{ tr('no_titles', 'No uploads yet.') }}
          </p>
          <article
            v-for="t in mine.titles"
            :key="t.id"
            class="cs-title"
          >
            <header>
              <b>{{ t.title }}</b><span
                class="cs-status"
                :class="t.status"
              >{{ tr('status_' + t.status, t.status.replace('_', ' ')) }}</span>
            </header>
            <p
              v-if="t.review_note"
              class="cs-note"
            >
              {{ t.review_note }}
            </p>
            <p class="cs-note">
              <button
                v-if="t.kind === 'music'"
                type="button"
                class="cs-chip"
                @click="toggleSound(t.id, !t.allow_sound_reuse)"
              >
                ♪ {{ t.allow_sound_reuse ? tr('sound_reuse_on', 'Sound reuse on') : tr('sound_reuse_off', 'Sound reuse off') }}
              </button>
              ▶ {{ t.plays }} · ✓ {{ t.completion_pct }}% · ♥ {{ t.likes }} · ↗ {{ t.shares }} · 🔓 {{ t.unlocks }} · {{ t.watch_hours }} h · {{ t.revenue_pew.toFixed(2) }} PEW
            </p>
            <p class="cs-note">
              {{ tr('access', 'Who can watch') }}: {{ t.access }}<template v-if="t.set_access === 'paid'">
                · {{ t.price_pew }} PEW
              </template><template v-if="t.auto_free_at">
                · {{ tr('free_from', 'Free from') }} {{ new Date(t.auto_free_at).toLocaleDateString() }}
              </template>
            </p>
            <div
              v-if="t.status !== 'taken_down' && t.set_access !== 'free'"
              class="cs-row"
            >
              <select v-model.number="months[t.id]">
                <option
                  v-for="m in monthOptions"
                  :key="m"
                  :value="m"
                >
                  {{ m }} {{ tr('months', 'months') }}
                </option>
              </select>
              <button
                type="button"
                @click="autoFree(t.id, 'reset')"
              >
                {{ tr('reset', 'Reset') }}
              </button>
              <button
                type="button"
                @click="autoFree(t.id, 'extend')"
              >
                {{ tr('extend', 'Extend') }}
              </button>
              <button
                type="button"
                @click="autoFree(t.id, 'never')"
              >
                {{ tr('never_free', 'Never free') }}
              </button>
            </div>
          </article>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useFileUpload } from '~/composables/use-file-upload'

type Settings = { margin_min_pct: number, margin_max_pct: number, movie_base_price_pew: number, music_base_price_pew: number, creator_share_pct: number, escrow_days: number, auto_free_min_months: number, auto_free_max_months: number }
type Mine = { held: number, released: number, countries: { key: string, pct: number }[], devices: { key: string, pct: number }[], titles: { id: string, kind: string, allow_sound_reuse: boolean, title: string, status: string, review_note: string | null, access: string, set_access: string, price_pew: number, auto_free_at: string | null, plays: number, completion_pct: number, likes: number, shares: number, unlocks: number, watch_hours: number, revenue_pew: number }[] }

const props = defineProps<{ kind: 'movie' | 'music' }>()
const emit = defineEmits<{ close: [] }>()
const { $t } = useNuxtApp()
const tr = (k: string, fallback: string) => String($t(`cinema.${k}`, fallback))
const { uploadFile } = useFileUpload()

const view = ref<'upload' | 'mine'>('upload')
const settings = ref<Settings | null>(null)
const mine = ref<Mine | null>(null)
const months = reactive<Record<string, number>>({})
const busy = ref(false); const msg = ref(''); const progress = ref(0)
const file = ref<File | null>(null); const poster = ref<File | null>(null); const duration = ref(0)
const form = reactive({
  kind: props.kind, title: '', credits: '', genres: '', language: (import.meta.client ? navigator.language : 'en').slice(0, 2), country: '', age_rating: 'all',
  description: '', access: 'free', margin_pct: 0, auto_free_months: 0, attest: false, allow_sound_reuse: false,
  rights: { type: 'own', owner: '', license_ref: '', proof_url: '', code: '', territories: '' }
})

const monthOptions = computed(() => {
  const s = settings.value
  if (!s) return []
  return [6, 12, 18, 24, 36, 48, 60, 72, 84, 96, 108, 120].filter(m => m >= s.auto_free_min_months && m <= s.auto_free_max_months)
})
const price = computed(() => {
  const s = settings.value
  if (!s) return 0
  const m = Math.min(Math.max(Number(form.margin_pct) || 0, s.margin_min_pct), s.margin_max_pct)
  return Math.round((form.kind === 'movie' ? s.movie_base_price_pew : s.music_base_price_pew) * (1 + m / 100) * 100) / 100
})
const errText = (e: unknown) => (e as { data?: { statusMessage?: string } }).data?.statusMessage || (e as Error).message || tr('error', 'Something went wrong, try again')

const pickFile = (e: Event) => {
  const f = (e.target as HTMLInputElement).files?.[0] ?? null
  file.value = f; duration.value = 0
  if (!f) return
  if (!form.title) form.title = f.name.replace(/\.[^.]+$/, '').slice(0, 160)
  const el = document.createElement(f.type.startsWith('audio/') ? 'audio' : 'video')
  el.preload = 'metadata'
  el.onloadedmetadata = () => { duration.value = Math.round(el.duration || 0); URL.revokeObjectURL(el.src) }
  el.src = URL.createObjectURL(f)
}
const pickPoster = (e: Event) => { poster.value = (e.target as HTMLInputElement).files?.[0] ?? null }

/** SHA-256 of the size plus the first 8 MB: catches the same file being re-uploaded. */
const fingerprint = async (f: File) => {
  const head = new Uint8Array(await f.slice(0, 8 * 1024 * 1024).arrayBuffer())
  const sized = new Uint8Array(head.length + 16)
  sized.set(new TextEncoder().encode(String(f.size).padStart(16, '0')))
  sized.set(head, 16)
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', sized))].map(b => b.toString(16).padStart(2, '0')).join('')
}

const put = (url: string, f: File) => new Promise<void>((resolve, reject) => {
  const x = new XMLHttpRequest()
  x.open('PUT', url)
  x.setRequestHeader('content-type', f.type || 'application/octet-stream')
  x.setRequestHeader('x-upsert', 'false')
  x.upload.onprogress = ev => { if (ev.lengthComputable) progress.value = Math.round(ev.loaded * 100 / ev.total) }
  x.onload = () => (x.status < 300 ? resolve() : reject(new Error(x.status === 413 ? tr('too_large', 'File is larger than the storage limit') : tr('upload_failed', 'Upload failed, try again'))))
  x.onerror = () => reject(new Error(tr('upload_failed', 'Upload failed, try again')))
  x.send(f)
})

const submit = async () => {
  if (!file.value) { msg.value = tr('pick_file', 'Choose a file'); return }
  if (!form.attest) { msg.value = tr('need_attest', 'Confirm you hold the rights'); return }
  if (form.rights.proof_url && !/^https:\/\//i.test(form.rights.proof_url)) { msg.value = tr('proof_https', 'Proof must be an https link'); return }
  busy.value = true; msg.value = ''; progress.value = 1
  try {
    const content_hash = await fingerprint(file.value)
    const slot = await $fetch<{ path: string, signedUrl: string }>('/api/cinema/upload-url', { method: 'POST', body: { mimeType: file.value.type, size: file.value.size } })
    await put(slot.signedUrl, file.value)
    const cover = poster.value ? await uploadFile(poster.value, 'posts') : null
    await $fetch('/api/cinema/titles', {
      method: 'POST',
      body: {
        ...form, genres: form.genres.split(',').map(g => g.trim()).filter(Boolean), video_path: slot.path, poster_url: cover?.url ?? null,
        content_hash, file_size: file.value.size, duration_s: duration.value
      }
    })
    msg.value = tr('submitted', 'Submitted. It goes live after the copyright review.')
    form.title = ''; form.description = ''; form.attest = false; form.allow_sound_reuse = false; file.value = null; poster.value = null; progress.value = 0
  } catch (e) { msg.value = errText(e); progress.value = 0 } finally { busy.value = false }
}

const loadMine = async () => {
  try {
    mine.value = await $fetch<Mine>('/api/cinema/mine')
    for (const t of mine.value.titles) months[t.id] ??= monthOptions.value[0] ?? 6
  } catch (e) { msg.value = errText(e) }
}
const toggleSound = async (id: string, allow: boolean) => {
  try { await $fetch(`/api/cinema/titles/${id}/sound`, { method: 'POST', body: { allow } }); await loadMine() } catch (e) { msg.value = errText(e) }
}
const autoFree = async (id: string, action: 'reset' | 'extend' | 'never') => {
  try { await $fetch(`/api/cinema/titles/${id}`, { method: 'PATCH', body: { auto_free: { action, months: months[id] } } }); await loadMine() } catch (e) { msg.value = errText(e) }
}

onMounted(async () => { settings.value = await $fetch<Settings>('/api/cinema/settings').catch(() => null) })
</script>

<style scoped>
.cs-sheet { position: fixed; inset: 0; z-index: 70; background: rgba(0,0,0,.7); display: flex; align-items: flex-end; justify-content: center; }
.cs-panel { position: relative; width: 100%; max-width: 640px; max-height: 94vh; overflow-y: auto; background: #111114; color: #fff; border-radius: 16px 16px 0 0; padding: 14px 14px calc(env(safe-area-inset-bottom) + 18px); }
.cs-x { position: absolute; right: 10px; top: 8px; background: rgba(255,255,255,.1); color: #fff; border: 0; border-radius: 50%; width: 32px; height: 32px; }
.cs-tabs { display: flex; gap: 6px; margin-bottom: 12px; padding-right: 40px; }
.cs-tabs button { background: #1f2937; color: #ccc; border: 0; border-radius: 14px; padding: 6px 12px; font-size: 13px; }
.cs-tabs button.on { background: #fff; color: #000; }
.cs-form { display: flex; flex-direction: column; gap: 10px; }
.cs-form label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: #ccc; }
.cs-form input:not([type=checkbox]):not([type=radio]), .cs-form select, .cs-form textarea { background: #1f2937; color: #fff; border: 0; border-radius: 8px; padding: 8px; }
.cs-two { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.cs-rights { display: flex; flex-direction: column; gap: 8px; border: 1px solid #333; border-radius: 10px; padding: 10px; }
.cs-rights label { flex-direction: row; align-items: center; gap: 8px; }
.cs-rights input:not([type=radio]):not([type=checkbox]) { background: #1f2937; color: #fff; border: 0; border-radius: 8px; padding: 8px; }
.cs-attest { align-items: flex-start !important; }
.cs-chip { background: #1f2937; color: #fff; border: 0; border-radius: 999px; padding: 2px 10px; margin-right: 6px; }
.cs-primary { background: #e11d48; color: #fff; border: 0; border-radius: 10px; padding: 10px; font-weight: 700; }
.cs-primary:disabled { opacity: .6; }
.cs-note { font-size: 12px; color: #aaa; margin: 2px 0; }
.cs-msg { font-size: 13px; color: #fbbf24; }
.cs-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px; }
.cs-grid div { display: flex; flex-direction: column; background: #1f2937; border-radius: 10px; padding: 10px; }
.cs-title { border-top: 1px solid #222; padding: 10px 0; }
.cs-title header { display: flex; justify-content: space-between; gap: 8px; }
.cs-status { font-size: 11px; padding: 2px 8px; border-radius: 8px; background: #374151; text-transform: capitalize; }
.cs-status.published { background: #166534; }
.cs-status.rejected, .cs-status.taken_down { background: #991b1b; }
.cs-row { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
.cs-row button, .cs-row select { background: #1f2937; color: #fff; border: 0; border-radius: 8px; padding: 6px 10px; font-size: 12px; }
</style>
