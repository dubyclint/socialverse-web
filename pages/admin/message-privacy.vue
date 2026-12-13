<!-- "Hide my Message button from non-PALs": users request, staff approve, reject or revoke. -->
<template>
  <div class="sa">
    <header class="sa-top">
      <NuxtLink to="/admin" class="sa-back"><Icon name="arrow-left" size="18" /> Control</NuxtLink>
      <h1>Message button privacy</h1>
    </header>
    <nav class="sa-tabs">
      <button v-for="t in TABS" :key="t.value" :class="{ active: tab === t.value }" @click="tab = t.value">{{ t.label }}</button>
    </nav>
    <form class="sa-row" @submit.prevent="load">
      <input v-model.trim="search" class="sa-input" style="flex:1" placeholder="Search username" aria-label="Search username" />
      <button class="sa-btn" type="submit">Search</button>
    </form>
    <p v-if="error" class="sa-error">{{ error }}</p>
    <p v-if="notice" class="sa-ok">{{ notice }}</p>
    <p v-if="loading" class="sa-muted">Loading…</p>
    <p v-else-if="!requests.length" class="sa-muted">No {{ tab }} requests.</p>
    <div v-for="r in requests" :key="r.user_id" class="sa-card sa-grid">
      <div class="sa-row">
        <NuxtLink :to="`/profile/${r.user_id}`" class="sa-who">
          <img :src="r.user?.avatar_url || '/default-avatar.svg'" alt="" />
          <div>
            <div class="sa-name">{{ r.user?.display_name || r.user?.username || r.user_id }}</div>
            <div class="sa-muted">@{{ r.user?.username }}</div>
          </div>
        </NuxtLink>
        <span class="sa-muted">Requested {{ new Date(r.created_at).toLocaleString() }}</span>
      </div>
      <p v-if="r.reason" class="sa-muted">Reason: {{ r.reason }}</p>
      <p v-if="r.review_note" class="sa-muted">Note: {{ r.review_note }}</p>
      <div v-if="r.status !== 'cancelled'" class="sa-row">
        <button v-if="r.status !== 'approved'" class="sa-btn ok" :disabled="busy" @click="act(r.user_id, 'approve')">Approve</button>
        <input v-if="r.status === 'pending' || r.status === 'approved'" v-model="notes[r.user_id]" class="sa-input" style="flex:1;min-width:160px" placeholder="Reason (required)" />
        <button v-if="r.status === 'pending'" class="sa-btn danger" :disabled="busy || !notes[r.user_id]" @click="act(r.user_id, 'reject')">Reject</button>
        <button v-if="r.status === 'approved'" class="sa-btn danger" :disabled="busy || !notes[r.user_id]" @click="act(r.user_id, 'revoke')">Revoke</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import '~/assets/css/staff-admin.css'

definePageMeta({ middleware: ['auth', 'route-guard'], layout: 'default' })
useHead({ title: 'Message button privacy' })

interface RequestRow {
  user_id: string, status: string, reason: string | null, review_note: string | null, created_at: string
  user: { username: string | null, display_name: string | null, avatar_url: string | null } | null
}

const TABS = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'revoked', label: 'Revoked' }
]
const tab = ref('pending')
const search = ref('')
const requests = ref<RequestRow[]>([])
const notes = reactive<Record<string, string>>({})
const loading = ref(false)
const busy = ref(false)
const error = ref('')
const notice = ref('')

const msg = (err: unknown, fallback: string) =>
  (err as { data?: { statusMessage?: string }, statusMessage?: string })?.data?.statusMessage
  || (err as { statusMessage?: string })?.statusMessage || fallback

const load = async () => {
  loading.value = true
  error.value = ''
  try {
    requests.value = (await $fetch<{ requests: RequestRow[] }>('/api/admin/message-privacy', { query: { status: tab.value, q: search.value || undefined } })).requests
  } catch (err) {
    error.value = msg(err, 'Could not load requests')
  } finally {
    loading.value = false
  }
}

const act = async (userId: string, action: 'approve' | 'reject' | 'revoke') => {
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    await $fetch('/api/admin/message-privacy/action', { method: 'POST', body: { userId, action, note: notes[userId] } })
    notice.value = { approve: 'Approved. Only PALs can now message or call this user.', reject: 'Rejected.', revoke: 'Revoked. Anyone can message this user again.' }[action]
    await load()
  } catch (err) {
    error.value = msg(err, 'Action failed')
  } finally {
    busy.value = false
  }
}

watch(tab, load)
onMounted(load)
</script>
