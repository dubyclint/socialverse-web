<template>
  <div class="studio">
    <p class="studio-note">Creator Studio · last 90 days. Earnings come from ads (external or internal) that render during an engaged view.</p>
    <nav class="studio-tabs"><button v-for="t in TABS" :key="t" type="button" :class="{ on: tab === t }" @click="tab = t">{{ t }}</button></nav>
    <p v-if="error" class="state-card">{{ error }}</p>
    <template v-else-if="data && tab === 'Overview'">
      <div class="studio-grid">
        <div><small>Total plays</small><b>{{ data.plays }}</b></div>
        <div><small>Ad-interacted engaged views</small><b>{{ data.adInteractedEngagedViews }}</b></div>
        <div><small>Reach the {{ data.engagedSeconds }}s ad window</small><b>{{ data.reachAdWindowPct }}%</b></div>
        <div><small>Ad earnings (PEW)</small><b>{{ Number(data.balance.lifetime_amount).toFixed(4) }}</b><small>Unpaid {{ Number(data.balance.pending_amount).toFixed(4) }}</small></div>
      </div>
      <h4>Audience drop-off</h4>
      <svg viewBox="0 0 300 120" class="studio-chart" role="img" aria-label="Retention by second">
        <line x1="30" x2="30" y1="10" y2="12" />
        <line :x1="x(data.engagedSeconds)" :x2="x(data.engagedSeconds)" y1="5" y2="105" class="mark" />
        <text :x="x(data.engagedSeconds) + 3" y="14" class="mark-label">{{ data.engagedSeconds }}s ad window</text>
        <polyline :points="data.curve.map(p => `${x(p.t)},${y(p.pct)}`).join(' ')" />
        <text x="2" y="14">100%</text><text x="8" y="106">0</text><text x="276" y="118">60s</text>
      </svg>
      <h4>Revenue ledger</h4>
      <p v-if="!data.ledger.length" class="state-card">No ad-share credits yet.</p>
      <ul v-else class="studio-ledger">
        <li v-for="r in data.ledger" :key="r.ad_request_id">
          <NuxtLink :to="`/veep?start=${r.post_id}`">Veep {{ r.post_id.slice(0, 8) }}</NuxtLink>
          <span>{{ r.network_source === 'internal_house' ? 'internal ad' : r.network_source }} · eCPM {{ Number(r.current_network_ecpm).toFixed(2) }}<template v-if="Number(r.fund_credit_amount)"> · fund +{{ Number(r.fund_credit_amount).toFixed(4) }}</template></span>
          <b>+{{ (Number(r.wallet_credit_amount) + Number(r.fund_credit_amount)).toFixed(6) }}</b>
        </li>
      </ul>
    </template>
    <template v-else-if="data && tab === 'Library'">
      <p v-if="!data.library.length" class="state-card">No content yet.</p>
      <table v-else class="studio-table">
        <thead><tr><th>Content</th><th>Views</th><th>Engaged</th><th>Eng. %</th><th>Earned</th></tr></thead>
        <tbody>
          <tr v-for="c in data.library" :key="c.id">
            <td><NuxtLink :to="`/posts/${c.id}`" class="lib-title">{{ c.title }}</NuxtLink><small>{{ new Date(c.created_at).toLocaleDateString() }} · ♥ {{ c.likes }} · 💬 {{ c.comments }} · ↗ {{ c.shares }}</small></td>
            <td>{{ c.views }}</td><td>{{ c.engagedViews }}</td><td>{{ c.engagementRate }}%</td><td>{{ c.earnings.toFixed(4) }}</td>
          </tr>
        </tbody>
      </table>
    </template>
    <template v-else-if="data && tab === 'Traffic'">
      <div class="studio-grid">
        <div><small>Followers</small><b>{{ data.traffic.followersPct }}%</b></div>
        <div><small>Non-followers</small><b>{{ data.traffic.nonFollowersPct }}%</b></div>
      </div>
      <h4>Where views come from ({{ data.traffic.total }})</h4>
      <div v-for="r in data.traffic.sources" :key="r.source" class="bar"><span>{{ SOURCE_LABEL[r.source] || r.source }}</span><i :style="{ width: `${r.pct}%` }" /><b>{{ r.pct }}%</b></div>
      <p v-if="!data.traffic.sources.length" class="state-card">No tracked views yet.</p>
    </template>
    <template v-else-if="data && tab === 'Audience'">
      <h4>Gender</h4>
      <div v-for="r in data.demographics.gender" :key="r.key" class="bar"><span>{{ r.key }}</span><i :style="{ width: `${r.pct}%` }" /><b>{{ r.pct }}%</b></div>
      <h4>Age</h4>
      <div v-for="r in data.demographics.age" :key="r.key" class="bar"><span>{{ r.key }}</span><i :style="{ width: `${r.pct}%` }" /><b>{{ r.pct }}%</b></div>
      <h4>Top countries</h4>
      <div v-for="r in data.demographics.countries" :key="r.key" class="bar"><span>{{ r.key }}</span><i :style="{ width: `${r.pct}%` }" /><b>{{ r.pct }}%</b></div>
      <p v-if="!data.demographics.gender.length" class="state-card">Not enough signed-in viewers yet.</p>
    </template>
    <template v-else-if="data && tab === 'Tips'">
      <ul class="tips"><li v-for="t in data.tips" :key="t">{{ t }}</li></ul>
    </template>
    <template v-else-if="tab === 'Scheduled'">
      <p v-if="!scheduled.length" class="state-card">Nothing scheduled. Pick a time in the composer to schedule a post or Veep.</p>
      <ul v-else class="studio-ledger">
        <li v-for="p in scheduled" :key="p.id">
          <span>{{ (p.content || 'Media post').slice(0, 60) }}</span>
          <small>{{ new Date(p.scheduled_at).toLocaleString() }}</small>
          <button type="button" class="mini" @click="scheduleAction(p.id, 'publish')">Publish now</button>
          <button type="button" class="mini" @click="scheduleAction(p.id, 'cancel')">Cancel</button>
        </li>
      </ul>
    </template>
    <p v-else class="state-card">Loading…</p>
  </div>
</template>

<script setup lang="ts">
interface Ledger { ad_request_id: string, post_id: string, ad_type_served: string, current_network_ecpm: number, wallet_credit_amount: number, fund_credit_amount: number, network_source: string }
interface Pct { key: string, count: number, pct: number }
interface Studio {
  library: { id: string, title: string, created_at: string, views: number, engagedViews: number, likes: number, comments: number, shares: number, engagementRate: number, earnings: number }[]
  traffic: { total: number, followersPct: number, nonFollowersPct: number, sources: { source: string, count: number, pct: number }[] }
  demographics: { gender: Pct[], age: Pct[], countries: Pct[] }
  tips: string[]
  engagedSeconds: number, plays: number, adInteractedEngagedViews: number, reachAdWindowPct: number, curve: { t: number, pct: number }[], ledger: Ledger[], balance: { pending_amount: number, lifetime_amount: number } }
const props = defineProps<{ userId?: string, pageId?: string }>()
const data = ref<Studio | null>(null)
const TABS = ['Overview', 'Library', 'Traffic', 'Audience', 'Tips', 'Scheduled'] as const
const tab = ref<typeof TABS[number]>('Overview')
const SOURCE_LABEL: Record<string, string> = { feed: 'Feed', profile: 'Profile', page: 'Page', veep: 'Veep', suggested: 'Suggested', search: 'Search', share: 'Shared links', other: 'Other' }
const scheduled = ref<{ id: string, content: string | null, scheduled_at: string }[]>([])
const loadScheduled = async () => { scheduled.value = (await $fetch<{ posts: typeof scheduled.value }>('/api/posts/scheduled').catch(() => ({ posts: [] }))).posts }
const scheduleAction = async (id: string, action: 'publish' | 'cancel') => {
  await $fetch(`/api/posts/${id}/schedule`, { method: 'POST', body: { action } }).catch(() => null)
  await loadScheduled()
}
watch(tab, (t) => { if (t === 'Scheduled') void loadScheduled() })
const error = ref('')
const x = (t: number) => 30 + (t / 60) * 265
const y = (pct: number) => 105 - pct * 0.95
watch(() => props.pageId || props.userId, async (id) => {
  data.value = null; error.value = ''
  try { data.value = await $fetch<Studio>('/api/creator/analytics', { query: props.pageId ? { pageId: id } : { userId: id } }) } catch (e) { error.value = (e as { data?: { statusMessage?: string } })?.data?.statusMessage || 'Could not load analytics' }
}, { immediate: true })
</script>

<style scoped>
.studio { padding: 8px 0; }
.studio-tabs { display: flex; gap: 6px; overflow-x: auto; margin-bottom: 10px; }
.studio-tabs button { flex-shrink: 0; padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; background: var(--surface-2, rgba(127,127,127,.12)); }
.studio-tabs button.on { background: #6d28d9; color: #fff; }
.studio-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.studio-table th { text-align: left; opacity: .7; font-weight: 600; padding: 4px; }
.studio-table td { padding: 6px 4px; border-top: 1px solid rgba(127,127,127,.2); vertical-align: top; }
.studio-table td small { display: block; opacity: .6; }
.lib-title { display: block; max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bar { display: grid; grid-template-columns: 90px 1fr 48px; align-items: center; gap: 8px; font-size: 12px; margin: 4px 0; text-transform: capitalize; }
.bar i { display: block; height: 8px; border-radius: 4px; background: linear-gradient(90deg, #6d28d9, #22d3ee); min-width: 2px; }
.bar b { text-align: right; }
.tips { padding-left: 18px; font-size: 13px; line-height: 1.5; }
.mini { padding: 4px 8px; border-radius: 8px; font-size: 11px; background: var(--surface-2, rgba(127,127,127,.12)); flex-shrink: 0; }
.studio-note { font-size: 12px; opacity: .7; margin: 0 0 8px; }
.studio-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.studio-grid div { display: flex; flex-direction: column; padding: 10px; border-radius: 10px; background: var(--surface-2, rgba(127,127,127,.12)); min-width: 0; }
.studio-grid small { font-size: 11px; opacity: .75; }
.studio-grid b { font-size: 18px; }
h4 { margin: 14px 0 6px; font-size: 14px; }
.studio-chart { width: 100%; height: auto; background: var(--surface-2, rgba(127,127,127,.12)); border-radius: 10px; }
.studio-chart polyline { fill: none; stroke: #3b82f6; stroke-width: 2; }
.studio-chart .mark { stroke: #f59e0b; stroke-dasharray: 3 3; }
.studio-chart text { font-size: 8px; fill: currentColor; opacity: .7; }
.studio-chart .mark-label { fill: #f59e0b; opacity: 1; }
.studio-ledger { list-style: none; padding: 0; margin: 0; }
.studio-ledger li { display: flex; gap: 8px; align-items: center; padding: 6px 0; border-bottom: 1px solid rgba(127,127,127,.2); font-size: 12px; min-width: 0; }
.studio-ledger span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; opacity: .8; }
.studio-ledger b { color: #10b981; flex-shrink: 0; }
</style>
