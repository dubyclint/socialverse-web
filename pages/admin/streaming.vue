<template>
  <div class="streaming-admin">
    <header class="page-header">
      <h1>Streaming Transport</h1>
      <p>
        Browser mesh keeps every viewer connected directly to the broadcaster, so it only holds up
        for small rooms. Point the app at a WebRTC media server (Cloudflare Stream, Dolby, LiveKit
        Cloud or any WHIP/WHEP endpoint) and the provider fans the stream out to large audiences.
      </p>
    </header>

    <p v-if="error" class="alert error">{{ error }}</p>
    <p v-if="notice" class="alert ok">{{ notice }}</p>

    <div class="status-box">
      <p><strong>Active now:</strong> {{ activeLabel }}</p>
      <p>Cloudflare Stream: <strong :class="status.cloudflareConfigured ? 'ok-t' : 'bad-t'">{{ status.cloudflareConfigured ? 'ready' : 'not ready' }}</strong><br><small>{{ status.cloudflareMessage }}</small></p>
      <ul v-if="status.cloudflareChecks.length" class="checks">
        <li v-for="c in status.cloudflareChecks" :key="c.variable"><code>{{ c.variable }}</code>: {{ c.result }}</li>
      </ul>
      <button type="button" class="recheck" :disabled="checking" @click="recheck">{{ checking ? 'Checking…' : 'Re-check Cloudflare' }}</button>
      <p>TURN relay (needed for peer-to-peer on mobile networks): <strong :class="status.turnConfigured ? 'ok-t' : 'bad-t'">{{ status.turnConfigured ? 'configured' : 'missing' }}</strong></p>
      <p v-if="saved === 'cloudflare' && !status.cloudflareConfigured" class="hint">Cloudflare is saved but not ready, so new LIVEs run peer-to-peer until it is fixed.</p>
    </div>

    <form class="config-form" @submit.prevent="save">
      <label>
        <span>Transport</span>
        <select v-model="form.provider">
          <option value="mesh">Peer-to-peer (no media server · best under ~20 viewers)</option>
          <option value="cloudflare">Cloudflare Stream (recommended · large audiences)</option>
          <option value="whip">Custom WHIP / WHEP media server</option>
        </select>
      </label>

      <p v-if="form.provider === 'cloudflare'" class="hint">
        Each broadcast gets its own Cloudflare live input automatically. Needs
        <code>CLOUDFLARE_STREAM_TOKEN</code> (an API token with Account → Stream → Edit) and
        <code>CLOUDFLARE_ACCOUNT_ID</code>. Every Cloudflare variable is tried and the first that works is used.
        Saving checks with Cloudflare first.
      </p>

      <template v-if="form.provider === 'whip'">
        <label>
          <span>WHIP ingest URL</span>
          <input
            v-model="form.whip_ingest_url"
            placeholder="https://provider.example/live/{streamKey}/whip"
            required
          >
        </label>
        <label>
          <span>WHEP playback URL</span>
          <input
            v-model="form.whep_playback_url"
            placeholder="https://provider.example/live/{streamKey}/whep"
            required
          >
        </label>
        <label>
          <span>Bearer token (optional)</span>
          <input v-model="form.bearer_token" type="password" autocomplete="off">
        </label>
        <p class="hint">
          <code>{streamKey}</code> and <code>{streamId}</code> are substituted per stream. The
          ingest URL is only ever sent to the broadcaster.
        </p>
      </template>

      <button type="submit" :disabled="saving">{{ saving ? 'Saving…' : 'Save' }}</button>
    </form>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'

definePageMeta({
  middleware: ['auth', 'profile-completion'],
  layout: 'default'
})

useHead({ title: 'Streaming Transport' })

interface StreamingConfig {
  provider: 'mesh' | 'whip' | 'cloudflare'
  whip_ingest_url: string
  whep_playback_url: string
  bearer_token: string
}

const form = reactive<StreamingConfig>({
  provider: 'mesh',
  whip_ingest_url: '',
  whep_playback_url: '',
  bearer_token: ''
})

const status = reactive({ cloudflareConfigured: false, cloudflareMessage: '', cloudflareChecks: [] as { variable: string, result: string }[], turnConfigured: false })
const checking = ref(false)
const saved = ref<StreamingConfig['provider']>('mesh')
const activeLabel = computed(() => {
  if (saved.value === 'cloudflare') return status.cloudflareConfigured ? 'Cloudflare Stream' : 'Peer-to-peer (Cloudflare not ready)'
  if (saved.value === 'whip') return 'Custom WHIP / WHEP media server'
  return 'Peer-to-peer'
})
const saving = ref(false)
const error = ref('')
const notice = ref('')

const message = (err: unknown, fallback: string) =>
  (err as { data?: { statusMessage?: string } })?.data?.statusMessage || fallback

type StatusReply = { data: StreamingConfig, status?: { cloudflareConfigured: boolean, cloudflareMessage: string, cloudflareChecks?: { variable: string, result: string }[], turnConfigured: boolean } }
const loadStatus = async (recheck = false) => {
  const res = await $fetch<StatusReply>('/api/admin/streaming-config', { query: recheck ? { recheck: '1' } : undefined })
  if (res.status) Object.assign(status, { ...res.status, cloudflareChecks: res.status.cloudflareChecks ?? [] })
  return res
}

onMounted(async () => {
  try {
    const res = await loadStatus()
    Object.assign(form, res.data)
    saved.value = res.data.provider
  } catch (err) {
    error.value = message(err, 'Failed to load streaming configuration')
  }
})

const recheck = async () => {
  checking.value = true
  try { await loadStatus(true) } catch (err) { error.value = message(err, 'Re-check failed') } finally { checking.value = false }
}

const save = async () => {
  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    await $fetch('/api/admin/streaming-config', { method: 'POST', body: { ...form } })
    saved.value = form.provider
    if (form.provider === 'cloudflare') status.cloudflareConfigured = true
    notice.value = 'Saved. New LIVEs use this transport.'
  } catch (err) {
    error.value = message(err, 'Failed to save streaming configuration')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.checks { margin: 0.25rem 0 0.5rem; padding-left: 1.1rem; font-size: 0.85rem; }
.checks li { margin: 0.15rem 0; word-break: break-word; }
.recheck { margin: 0.25rem 0 0.5rem; padding: 0.35rem 0.8rem; border-radius: 6px; border: 1px solid #475569; background: transparent; color: inherit; }
.streaming-admin {
  padding: 1.5rem;
  max-width: 720px;
}

.status-box { margin-top: 1rem; padding: 0.75rem 1rem; border: 1px solid #334155; border-radius: 0.6rem; font-size: 0.85rem; display: grid; gap: 0.25rem; }
.status-box p { margin: 0; }
.ok-t { color: #34d399; }
.bad-t { color: #f87171; }
.page-header p {
  color: #94a3b8;
  font-size: 0.9rem;
}

.config-form {
  display: grid;
  gap: 0.9rem;
  margin-top: 1.25rem;
}

label {
  display: grid;
  gap: 0.3rem;
  font-size: 0.85rem;
}

input,
select {
  padding: 0.5rem 0.6rem;
  border-radius: 0.5rem;
  border: 1px solid var(--border-color, #1e293b);
  background: transparent;
  color: inherit;
}

.hint {
  font-size: 0.78rem;
  color: #94a3b8;
}

button {
  justify-self: start;
  padding: 0.55rem 1.1rem;
  border-radius: 0.5rem;
  border: none;
  background: #2563eb;
  color: #fff;
  cursor: pointer;
}

.alert {
  padding: 0.6rem 0.8rem;
  border-radius: 0.5rem;
  font-size: 0.85rem;
}

.alert.error {
  background: rgba(239, 68, 68, 0.12);
  color: #fca5a5;
}

.alert.ok {
  background: rgba(34, 197, 94, 0.12);
  color: #86efac;
}
</style>
