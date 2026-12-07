<!-- Username changes: users request, staff approve or reject (one change per 6 months). -->
<template>
  <div class="sa">
    <header class="sa-top">
      <NuxtLink to="/admin" class="sa-back"><Icon name="arrow-left" size="18" /> Control</NuxtLink>
      <h1>Username changes</h1>
    </header>
    <nav class="sa-tabs">
      <button v-for="t in TABS" :key="t.value" :class="{ active: tab === t.value }" @click="tab = t.value">{{ t.label }}</button>
    </nav>
    <p v-if="error" class="sa-error">{{ error }}</p>
    <p v-if="notice" class="sa-ok">{{ notice }}</p>
    <p v-if="loading" class="sa-muted">Loading…</p>
    <p v-else-if="!requests.length" class="sa-muted">No {{ tab }} requests.</p>
    <div v-for="r in requests" :key="r.id" class="sa-card sa-grid">
      <div class="sa-row">
        <NuxtLink :to="`/profile/${r.user_id}`" class="sa-who">
          <img :src="r.user?.avatar_url || '/default-avatar.svg'" alt="" />
          <div>
            <div class="sa-name">{{ r.user?.display_name || r.old_username }}</div>
            <div class="sa-muted">@{{ r.old_username }} → <strong>@{{ r.new_username }}</strong></div>
          </div>
        </NuxtLink>
        <span class="sa-muted">Requested {{ new Date(r.created_at).toLocaleString() }}</span>
      </div>
      <p class="sa-muted">
        Account created {{ r.user?.created_at ? new Date(r.user.created_at).toLocaleDateString() : '—' }}
        · last username change {{ r.user?.username_changed_at ? new Date(r.user.username_changed_at).toLocaleDateString() : 'never' }}
      </p>
      <p v-if="r.review_note" class="sa-muted">Note: {{ r.review_note }}</p>
      <div v-if="r.status === 'pending'" class="sa-row">
        <button class="sa-btn ok" :disabled="busy" @click="act(r.id, 'approve')">Approve</button>
        <input v-model="notes[r.id]" class="sa-input" style="flex:1;min-width:160px" placeholder="Reason (required to reject)" />
        <button class="sa-btn danger" :disabled="busy || !notes[r.id]" @click="act(r.id, 'reject')">Reject</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import '~/assets/css/staff-admin.css'

definePageMeta({ middleware: ['auth', 'route-guard'], layout: 'default' })
useHead({ title: 'Username changes' })

interface RequestRow {
  id: string, user_id: string, old_username: string, new_username: string, status: string, review_note: string | null, created_at: string
  user: { display_name: string | null, avatar_url: string | null, username_changed_at: string | null, created_at: string | null } | null
}

const TABS = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' }
]
const tab = ref('pending')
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
    requests.value = (await $fetch<{ requests: RequestRow[] }>('/api/admin/username-requests', { query: { status: tab.value } })).requests
  } catch (err) {
    error.value = msg(err, 'Could not load requests')
  } finally {
    loading.value = false
  }
}

const act = async (requestId: string, action: 'approve' | 'reject') => {
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    await $fetch('/api/admin/username-requests/action', { method: 'POST', body: { requestId, action, note: notes[requestId] } })
    notice.value = action === 'approve' ? 'Approved. The username has been changed.' : 'Rejected.'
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
