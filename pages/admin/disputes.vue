<template>
  <div class="dsp">
    <header class="head">
      <NuxtLink to="/admin" class="back">←</NuxtLink>
      <h1>P2P disputes</h1>
      <button class="btn" :disabled="loading" @click="load">Refresh</button>
    </header>
    <p v-if="error" class="err">{{ error }}</p>
    <p v-if="!loading && !trades.length" class="muted">No open disputes.</p>
    <article v-for="t in trades" :key="t.id" class="card">
      <div class="row">
        <strong>{{ Number(t.amount).toLocaleString() }} PEW</strong>
        <small>{{ t.kind || 'deposit' }} · opened {{ new Date(t.updated_at || t.created_at).toLocaleString() }}</small>
      </div>
      <p v-if="t.dispute_reason" class="reason">{{ t.dispute_reason }}</p>
      <div class="actions">
        <NuxtLink v-if="t.support_ticket_id" class="btn primary" :to="`/support/${t.support_ticket_id}`">Open dispute chat</NuxtLink>
        <template v-else>
          <textarea v-model="notes[t.id]" rows="2" placeholder="Reason for the decision (required)" />
          <button class="btn primary" :disabled="busy === t.id" @click="decide(t.id, 'release')">Release PEW to buyer</button>
          <button class="btn danger" :disabled="busy === t.id" @click="decide(t.id, 'cancel')">Return PEW to holder</button>
        </template>
      </div>
    </article>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ middleware: ['auth', 'admin'], layout: 'default' })
useHead({ title: 'P2P disputes · Viorp' })

interface Trade { id: string, amount: number, kind?: string | null, status: string, dispute_reason?: string | null, support_ticket_id?: string | null, created_at: string, updated_at?: string | null }

const trades = ref<Trade[]>([])
const notes = reactive<Record<string, string>>({})
const loading = ref(false)
const busy = ref<string | null>(null)
const error = ref('')
const errMsg = (e: unknown) => (e as { data?: { statusMessage?: string }, message?: string })?.data?.statusMessage || (e as Error)?.message || 'Something went wrong'

async function load() {
  loading.value = true
  error.value = ''
  try {
    const res = await $fetch<{ trades: Trade[] }>('/api/admin/p2p/trades', { query: { status: 'disputed' } })
    trades.value = res.trades
  } catch (e) { error.value = errMsg(e) } finally { loading.value = false }
}

async function decide(id: string, action: 'release' | 'cancel') {
  const note = (notes[id] || '').trim()
  if (!note) { error.value = 'Write the reason for the decision'; return }
  busy.value = id
  try {
    await $fetch(`/api/p2p/trades/${id}/decide`, { method: 'POST', body: { action, note } })
    await load()
  } catch (e) { error.value = errMsg(e) } finally { busy.value = null }
}

onMounted(load)
</script>

<style scoped>
.dsp { max-width: 760px; margin: 0 auto; padding: 16px; color: #e2e8f0; }
.head { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
.head h1 { flex: 1; font-size: 20px; font-weight: 700; }
.back { font-size: 20px; }
.card { background: #0f172a; border: 1px solid #1e293b; border-radius: 12px; padding: 14px; margin-bottom: 12px; }
.row { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.row small, .muted { color: #94a3b8; }
.reason { margin: 8px 0; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.actions textarea { width: 100%; background: #020617; border: 1px solid #334155; border-radius: 10px; padding: 8px; color: #f8fafc; font-size: 16px; }
.btn { padding: 8px 14px; border-radius: 10px; background: #1e293b; color: #f8fafc; font-weight: 600; }
.btn.primary { background: #6d28d9; }
.btn.danger { background: #b91c1c; }
.err { color: #fca5a5; margin-bottom: 8px; }
</style>
