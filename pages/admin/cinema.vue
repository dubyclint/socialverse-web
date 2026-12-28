<template>
  <div class="mx-auto max-w-2xl p-4 text-white">
    <NuxtLink
      to="/admin"
      class="text-sm text-blue-400"
    >
      ← Control
    </NuxtLink>
    <h1 class="mt-2 text-xl font-bold">
      Movies & Music
    </h1>
    <p class="mb-4 text-sm text-zinc-400">
      Pricing, creator margins, escrow and auto-free limits; copyright review and claims. Escrow held: {{ data?.escrow_held?.toFixed(2) ?? '…' }} PEW.
    </p>
    <form
      v-if="data"
      class="space-y-2"
      @submit.prevent="save"
    >
      <label
        v-for="f in FIELDS"
        :key="f.key"
        class="flex items-center justify-between gap-3 rounded-lg bg-zinc-900 p-3 text-sm"
      >
        <span>{{ f.label }}</span>
        <input
          v-model.number="form[f.key]"
          type="number"
          min="0"
          class="w-32 rounded bg-zinc-800 px-2 py-1 text-right"
        >
      </label>
      <label class="flex items-center justify-between gap-3 rounded-lg bg-zinc-900 p-3 text-sm">
        <span>Show ads before free titles</span><input
          v-model="form.ads_on_free"
          type="checkbox"
        >
      </label>
      <button
        class="w-full rounded-lg bg-blue-600 py-2 font-semibold"
        :disabled="busy"
      >
        {{ busy ? 'Saving…' : 'Save settings' }}
      </button>
    </form>
    <p
      v-if="msg"
      class="mt-2 text-sm text-amber-400"
    >
      {{ msg }}
    </p>

    <h2 class="mt-6 text-lg font-semibold">
      Copyright review ({{ data?.queue.length ?? 0 }})
    </h2>
    <article
      v-for="t in data?.queue ?? []"
      :key="t.id"
      class="mt-2 rounded-lg bg-zinc-900 p-3 text-sm"
    >
      <b>{{ t.title }}</b> · {{ t.kind }} · @{{ t.username }} · {{ t.access }}<template v-if="t.access === 'paid'">
        {{ t.price_pew }} PEW
      </template>
      <p class="text-zinc-400">
        {{ t.credits }} · {{ t.genres.join(', ') }} · {{ t.language }}
      </p>
      <p class="text-zinc-400">
        Rights: {{ t.rights.type }} · owner {{ t.rights.owner || '—' }} · {{ t.rights.code || 'no code' }} · {{ t.rights.territories }}<template v-if="t.rights.license_ref">
          · licence {{ t.rights.license_ref }}
        </template>
      </p>
      <a
        v-if="/^https:\/\//i.test(t.rights.proof_url || '')"
        :href="t.rights.proof_url"
        target="_blank"
        rel="noopener"
        class="text-blue-400"
      >Proof</a>
      <p class="text-zinc-400">
        Streaming: {{ t.hls_status || 'pending' }} · Fingerprint: <template v-if="!t.copyright_match">
          not checked yet
        </template><template v-else>
          {{ t.copyright_match.catalog.length ? '' : 'no Viorp catalogue match' }} · AcoustID {{ t.copyright_match.acoustid_status === 'not_configured' ? 'not configured (set ACOUSTID_API_KEY)' : t.copyright_match.acoustid_status }}
        </template>
      </p>
      <p
        v-for="m in [...(t.copyright_match?.catalog ?? []).map(c => `Sounds like Viorp title “${c.title}” (${Math.round(c.score * 100)}%)`), ...(t.copyright_match?.acoustid ?? []).map(c => `Matches “${c.title}” by ${c.artist || 'unknown'} (${Math.round(c.score * 100)}%)`)]"
        :key="m"
        class="text-amber-400"
      >
        ⚠ {{ m }}
      </p>
      <video
        v-if="t.preview"
        :src="t.preview"
        controls
        preload="metadata"
        class="mt-2 max-h-60 w-full rounded bg-black"
      />
      <input
        v-model="notes[t.id]"
        placeholder="Note to creator"
        class="mt-2 w-full rounded bg-zinc-800 px-2 py-1"
      >
      <div class="mt-2 flex gap-2">
        <button
          class="rounded bg-emerald-600 px-3 py-1"
          @click="review(t.id, 'approve')"
        >
          Approve
        </button>
        <button
          class="rounded bg-red-600 px-3 py-1"
          @click="review(t.id, 'reject')"
        >
          Reject
        </button>
      </div>
    </article>

    <h2 class="mt-6 text-lg font-semibold">
      Open copyright claims ({{ data?.claims.length ?? 0 }})
    </h2>
    <article
      v-for="c in data?.claims ?? []"
      :key="c.id"
      class="mt-2 rounded-lg bg-zinc-900 p-3 text-sm"
    >
      <b>{{ c.media_titles?.title }}</b> · {{ new Date(c.created_at).toLocaleString() }}
      <p class="text-zinc-300">
        {{ c.reason }}
      </p>
      <a
        v-if="/^https:\/\//i.test(c.evidence_url || '')"
        :href="c.evidence_url ?? undefined"
        target="_blank"
        rel="noopener"
        class="text-blue-400"
      >Evidence</a>
      <div class="mt-2 flex gap-2">
        <button
          class="rounded bg-red-600 px-3 py-1"
          @click="resolve(c.id, 'uphold')"
        >
          Uphold (take down, forfeit escrow)
        </button>
        <button
          class="rounded bg-zinc-700 px-3 py-1"
          @click="resolve(c.id, 'dismiss')"
        >
          Dismiss
        </button>
      </div>
    </article>

    <h2 class="mt-6 text-lg font-semibold">
      Live titles
    </h2>
    <div
      v-for="t in data?.titles ?? []"
      :key="t.id"
      class="mt-1 flex items-center justify-between gap-2 rounded bg-zinc-900 p-2 text-sm"
    >
      <span>{{ t.title }} · {{ t.kind }} · ▶ {{ t.plays }} · 🔓 {{ t.unlocks }} · {{ Number(t.revenue_pew).toFixed(2) }} PEW</span>
      <button
        v-if="t.status === 'published'"
        class="rounded bg-red-700 px-2 py-1"
        @click="review(t.id, 'takedown')"
      >
        Take down
      </button>
      <button
        v-else
        class="rounded bg-emerald-700 px-2 py-1"
        @click="review(t.id, 'restore')"
      >
        Restore
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ middleware: ['auth', 'route-guard'], layout: 'default' })

type Rights = { type: string, owner?: string, code?: string, territories?: string, license_ref?: string, proof_url?: string }
type Data = {
  settings: Record<string, number | boolean>, escrow_held: number
  queue: { id: string, title: string, kind: string, username: string | null, access: string, price_pew: number, credits: string | null, genres: string[], language: string | null, rights: Rights, preview: string | null, hls_status?: string, copyright_match?: { catalog: { id: string, title: string, score: number }[], acoustid: { title: string, artist: string, score: number }[] | null, acoustid_status: string } | null }[]
  claims: { id: string, reason: string, evidence_url: string | null, created_at: string, media_titles: { title: string } | null }[]
  titles: { id: string, title: string, kind: string, status: string, plays: number, unlocks: number, revenue_pew: number }[]
}
const FIELDS = [
  { key: 'subscription_price_pew', label: 'Subscription price (PEW / 30 days)' },
  { key: 'movie_base_price_pew', label: 'Movie base price (PEW)' },
  { key: 'music_base_price_pew', label: 'Music base price (PEW)' },
  { key: 'margin_min_pct', label: 'Creator margin minimum (%)' },
  { key: 'margin_max_pct', label: 'Creator margin maximum (%)' },
  { key: 'creator_share_pct', label: 'Creator share of each unlock (%)' },
  { key: 'escrow_days', label: 'Copyright escrow hold (days)' },
  { key: 'auto_free_min_months', label: 'Auto-free earliest (months)' },
  { key: 'auto_free_max_months', label: 'Auto-free latest (months)' }
] as const
const data = ref<Data | null>(null)
const form = reactive<Record<string, number | boolean>>({})
const notes = reactive<Record<string, string>>({})
const busy = ref(false); const msg = ref('')
const errText = (e: unknown) => (e as { data?: { statusMessage?: string } }).data?.statusMessage || 'Failed'

const load = async () => {
  try { data.value = await $fetch<Data>('/api/admin/cinema'); Object.assign(form, data.value.settings) } catch (e) { msg.value = errText(e) }
}
const save = async () => {
  busy.value = true; msg.value = ''
  try { await $fetch('/api/admin/cinema/settings', { method: 'PUT', body: form }); msg.value = 'Saved' } catch (e) { msg.value = errText(e) } finally { busy.value = false }
}
const review = async (id: string, action: string) => {
  try { await $fetch('/api/admin/cinema/review', { method: 'POST', body: { id, action, note: notes[id] } }); await load() } catch (e) { msg.value = errText(e) }
}
const resolve = async (id: string, action: string) => {
  try { await $fetch('/api/admin/cinema/claim', { method: 'POST', body: { id, action } }); await load() } catch (e) { msg.value = errText(e) }
}
onMounted(load)
</script>
