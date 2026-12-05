<!-- Control dashboard audience insights: users by country/gender/age, activity hours, feature usage, traffic surfaces. -->
<template>
  <div class="sa">
    <header class="sa-top">
      <NuxtLink to="/admin" class="sa-back"><Icon name="arrow-left" size="18" /> Control</NuxtLink>
      <h1>Audience insights</h1>
    </header>
    <nav class="sa-tabs">
      <button v-for="d in [7, 30, 90, 365]" :key="d" :class="{ active: days === d }" @click="days = d">{{ d }} days</button>
    </nav>
    <p v-if="error" class="sa-error">{{ error }}</p>
    <p v-else-if="!data" class="ins-muted">Loading…</p>
    <template v-else>
      <section class="ins-grid">
        <div v-for="(v, k) in data.totals" :key="k"><small>{{ TOTAL_LABEL[k] || k }}</small><b>{{ fmt(v) }}</b></div>
      </section>
      <section class="ins-card">
        <h3>Activity by hour (UTC, last 7 days of views)</h3>
        <div class="ins-hours">
          <div v-for="h in hours" :key="h.hour" class="ins-hour" :title="`${h.hour}:00 — ${h.count}`"><i :style="{ height: `${maxHour ? (h.count / maxHour) * 100 : 0}%` }" /><small v-if="h.hour % 3 === 0">{{ h.hour }}</small></div>
        </div>
        <p v-if="peak" class="ins-muted">Peak hour {{ peak.hour }}:00 UTC.</p>
      </section>
      <section class="ins-card">
        <h3>Feature usage ({{ data.days }} days)</h3>
        <div v-for="r in usage" :key="r.key" class="ins-bar"><span>{{ USAGE_LABEL[r.key] || r.key }}</span><i :style="{ width: `${r.pct}%` }" /><b>{{ fmt(r.count) }}</b></div>
      </section>
      <section v-for="block in BLOCKS" :key="block.key" class="ins-card">
        <h3>{{ block.title }}</h3>
        <div v-for="r in withPct(data[block.key])" :key="r.key" class="ins-bar"><span>{{ r.key }}</span><i :style="{ width: `${r.pct}%` }" /><b>{{ r.pct }}% <small>({{ fmt(r.count) }})</small></b></div>
        <p v-if="!data[block.key].length" class="ins-muted">No data yet.</p>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ middleware: ['auth', 'route-guard'], layout: 'default' })
useHead({ title: 'Audience insights' })

interface Row { key: string, count: number }
interface Insights {
  days: number
  totals: Record<string, number>
  countries: Row[], gender: Row[], age: Row[], surfaces: Row[]
  hours: { hour: number, count: number }[]
  usage: Record<string, number>
}
const BLOCKS = [
  { key: 'countries', title: 'Users by country' }, { key: 'gender', title: 'Users by gender' },
  { key: 'age', title: 'Users by age' }, { key: 'surfaces', title: 'Where views happen' }
] as const
const TOTAL_LABEL: Record<string, string> = { users: 'Total users', dau: 'Active today', wau: 'Active 7 days', mau: 'Active 30 days', new_in_window: 'New sign-ups' }
const USAGE_LABEL: Record<string, string> = { posts: 'Posts & Veeps', views: 'Content views', chat_messages: 'Chat messages', statuses: 'Statuses', streams: 'Live streams', gifts: 'Gifts', p2p_trades: 'P2P trades', support_tickets: 'Support tickets', statements: 'Wallet statements' }
const days = ref(30)
const data = ref<Insights | null>(null)
const error = ref('')
const fmt = (n: number) => Intl.NumberFormat(undefined, { notation: 'compact' }).format(Number(n || 0))
const withPct = (rows: Row[]) => { const t = rows.reduce((s, r) => s + Number(r.count), 0); return rows.map(r => ({ ...r, pct: t ? Math.round((Number(r.count) / t) * 1000) / 10 : 0 })) }
const hours = computed(() => Array.from({ length: 24 }, (_, hour) => ({ hour, count: Number(data.value?.hours.find(h => h.hour === hour)?.count ?? 0) })))
const maxHour = computed(() => Math.max(0, ...hours.value.map(h => h.count)))
const peak = computed(() => maxHour.value ? hours.value.find(h => h.count === maxHour.value) : null)
const usage = computed(() => {
  const rows = Object.entries(data.value?.usage ?? {}).map(([key, count]) => ({ key, count: Number(count) })).sort((a, b) => b.count - a.count)
  const max = Math.max(1, ...rows.map(r => r.count))
  return rows.map(r => ({ ...r, pct: Math.round((r.count / max) * 100) }))
})
const load = async () => {
  data.value = null; error.value = ''
  try { data.value = await $fetch<Insights>('/api/admin/insights', { query: { days: days.value } }) } catch (e) { error.value = (e as { data?: { statusMessage?: string } })?.data?.statusMessage || 'Could not load insights' }
}
watch(days, load)
onMounted(load)
</script>

<style scoped>
.ins-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 8px; margin: 12px 0; }
.ins-grid div, .ins-card { padding: 12px; border-radius: 12px; background: var(--surface-2, rgba(127,127,127,.12)); }
.ins-grid div { display: flex; flex-direction: column; }
.ins-grid small { font-size: 11px; opacity: .7; }
.ins-grid b { font-size: 20px; }
.ins-card { margin: 10px 0; }
.ins-card h3 { margin: 0 0 8px; font-size: 14px; }
.ins-bar { display: grid; grid-template-columns: 110px 1fr 90px; align-items: center; gap: 8px; font-size: 12px; margin: 4px 0; text-transform: capitalize; }
.ins-bar i { display: block; height: 8px; border-radius: 4px; background: linear-gradient(90deg, #6d28d9, #22d3ee); min-width: 2px; }
.ins-bar b { text-align: right; }
.ins-bar b small { opacity: .6; font-weight: 400; }
.ins-hours { display: grid; grid-template-columns: repeat(24, 1fr); gap: 2px; height: 110px; align-items: end; }
.ins-hour { display: flex; flex-direction: column; justify-content: flex-end; height: 100%; position: relative; }
.ins-hour i { display: block; background: #6d28d9; border-radius: 2px 2px 0 0; min-height: 1px; }
.ins-hour small { position: absolute; bottom: -14px; font-size: 9px; opacity: .6; }
.ins-muted { font-size: 12px; opacity: .7; margin-top: 16px; }
</style>
