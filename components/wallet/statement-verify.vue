<template>
  <section class="space-y-4">
    <nav class="grid grid-cols-2 sm:grid-cols-4 gap-2">
      <button v-for="o in OPTIONS" :key="o.key" type="button" class="p-3 rounded-xl border text-left text-xs"
        :class="option === o.key ? 'border-indigo-500 bg-indigo-600/15 text-white' : 'border-slate-800 bg-slate-900 text-slate-300'" @click="option = o.key">
        <b class="block text-sm">{{ o.key }}. {{ o.title }}</b>{{ o.hint }}
      </button>
    </nav>
    <p v-if="error" class="text-sm text-rose-400">{{ error }}</p>
    <p v-if="notice" class="text-sm text-emerald-400">{{ notice }}</p>

    <!-- A: request statement -->
    <div v-if="option === 'A'" class="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
      <label class="block text-xs text-slate-400">{{ $t('ui.transactions_1e32', 'Transactions') }}
        <select v-model="form.filter" class="field">
          <option v-for="(label, key) in FILTERS" :key="key" :value="key">{{ label }}</option>
        </select>
      </label>
      <div class="grid grid-cols-2 gap-3">
        <label class="block text-xs text-slate-400">{{ $t('ui.from_3f66', 'From') }}<input v-model="form.start" type="date" :min="minDate" :max="today" class="field"></label>
        <label class="block text-xs text-slate-400">{{ $t('ui.to_ae79', 'To') }}<input v-model="form.end" type="date" :min="form.start || minDate" :max="today" class="field"></label>
      </div>
      <label class="block text-xs text-slate-400">{{ $t('ui.document_e214', 'Document') }}
        <select v-model="form.format" class="field"><option value="pdf">{{ $t('ui.pdf_d613', 'PDF') }}</option><option value="word">{{ $t('ui.word_4436', 'Word') }}</option></select>
      </label>
      <p class="text-[11px] text-slate-500">{{ $t('ui.up_to_7_years_per_statement_hist_be8e', 'Up to 7 years per statement. History is kept 7 years. Fee:') }} {{ fees.statement }} {{ $t('ui.pew_5cb6', 'PEW.') }}</p>
      <button class="btn-primary" :disabled="busy" @click="requestStatement">{{ busy ? 'Preparing…' : `Get statement (${fees.statement} PEW)` }}</button>
    </div>

    <!-- B: my statements & codes -->
    <div v-if="option === 'B'" class="space-y-3">
      <p v-if="!statements.length" class="text-sm text-slate-400 text-center p-6 bg-slate-900 border border-slate-800 rounded-xl">{{ $t('ui.no_statements_yet_e99e', 'No statements yet.') }}</p>
      <article v-for="s in statements" :key="s.id" class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
        <div class="flex flex-wrap justify-between gap-2">
          <b class="font-mono text-white">{{ s.statement_code }}</b>
          <span class="text-xs text-slate-400">{{ FILTERS[s.filter] || s.filter }} · {{ s.period_start }} → {{ s.period_end }}</span>
        </div>
        <div class="flex flex-wrap gap-2">
          <button class="btn" :disabled="busy" @click="download(s, 'pdf')">{{ $t('ui.download_pdf_98e5', 'Download PDF') }}</button>
          <button class="btn" :disabled="busy" @click="download(s, 'word')">{{ $t('ui.download_word_f98e', 'Download Word') }}</button>
          <button class="btn" @click="openDoc(s, 'pdf')">{{ $t('ui.print_5b22', 'Print') }}</button>
          <button class="btn" :disabled="busy" @click="createCode(s)">{{ $t('ui.new_verification_code_baac', 'New verification code (') }}{{ fees.verify_code }} {{ $t('ui.pew_per_30_days_5c18', 'PEW per 30 days)') }}</button>
          <select v-model="durations[s.id]" class="field !w-auto !mt-0">
            <option v-for="d in DURATIONS" :key="d.ms" :value="d.ms">{{ d.label }}</option>
          </select>
        </div>
        <div v-for="c in s.codes" :key="c.id" class="flex flex-wrap items-center gap-2 text-xs border-t border-slate-800 pt-2">
          <span class="font-mono text-white">{{ c.code }}</span>
          <span :class="codeLive(c) ? 'text-emerald-400' : 'text-slate-500'">{{ codeLive(c) ? `valid until ${new Date(c.expires_at).toLocaleString()}` : (c.is_active ? 'expired' : 'deactivated') }}</span>
          <span class="text-slate-400">{{ c.uses }}/{{ c.max_uses }} {{ $t('ui.uses_a7e2', 'uses') }}</span>
          <button v-if="c.is_active" class="btn" :disabled="busy" @click="codeAction(s, c, 'extend')">{{ $t('ui.extend_4f23', 'Extend (') }}{{ fees.extend }} {{ $t('ui.pew_25d8', 'PEW)') }}</button>
          <button v-if="c.is_active" class="btn" :disabled="busy" @click="codeAction(s, c, 'deactivate')">{{ $t('ui.deactivate_d65d', 'Deactivate') }}</button>
        </div>
        <p class="text-[11px] text-slate-500">{{ $t('ui.externally_verified_6e32', 'Externally verified') }} {{ s.verifications.filter(v => v.outcome === 'verified').length }}/{{ maxExternal }} {{ $t('ui.times_11a5', 'times.') }}</p>
      </article>
    </div>

    <!-- C: verify someone's statement -->
    <div v-if="option === 'C'" class="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
      <p class="text-xs text-slate-400">{{ $t('ui.requires_kyc_or_a_verified_badge_a119', 'Requires KYC or a verified badge. Each code works 3 times; a statement can be verified by 2 external parties.') }}</p>
      <input v-model="verifyForm.statementCode" class="field font-mono uppercase" :placeholder="$t('ui.statement_id_a0ff', 'Statement ID')" maxlength="24">
      <input v-model="verifyForm.code" class="field font-mono uppercase" :placeholder="$t('ui.verification_code_80f2', 'Verification code')" maxlength="24">
      <button class="btn-primary" :disabled="busy" @click="verify">{{ $t('ui.verify_statement_3124', 'Verify statement') }}</button>
      <div v-if="verified" class="border border-emerald-600/50 bg-emerald-600/10 rounded-xl p-3 text-sm space-y-1">
        <b class="text-emerald-400">{{ $t('ui.genuine_viorp_statement_786a', 'Genuine Viorp statement') }}</b>
        <p>{{ verified.holder?.name }} · {{ verified.period_start }} → {{ verified.period_end }}</p>
        <p v-if="verified.totals?.opening_balance != null">{{ $t('ui.opening_56e4', 'Opening') }} {{ fmt(verified.totals.opening_balance) }} {{ $t('ui.closing_e65e', '· Closing') }} {{ fmt(verified.totals.closing_balance) }} {{ $t('ui.pew_b56e', 'PEW') }}</p>
        <p>{{ $t('ui.credits_bfac', 'Credits') }} {{ fmt(verified.totals?.credit) }} {{ $t('ui.debits_974f', '· Debits') }} {{ fmt(verified.totals?.debit) }} {{ $t('ui.net_6585', '· Net') }} {{ fmt(verified.totals?.net) }} {{ $t('ui.pew_2716', 'PEW ·') }} {{ verified.totals?.count }} {{ $t('ui.lines_8525', 'lines') }}</p>
      </div>
    </div>

    <!-- D: verification queue -->
    <div v-if="option === 'D'" class="bg-slate-900 border border-slate-800 rounded-xl divide-y divide-slate-800">
      <p v-if="!queue.verifiedByMe.length && !queue.checksOnMine.length" class="text-sm text-slate-400 p-6 text-center">{{ $t('ui.no_verifications_in_the_last_6_m_d239', 'No verifications in the last 6 months.') }}</p>
      <div v-for="v in queue.checksOnMine" :key="v.id" class="px-4 py-3 text-xs">
        <b class="text-white">{{ v.verifier_name || 'Someone' }}</b> {{ v.outcome === 'verified' ? 'verified' : 'failed to verify' }} <span class="font-mono">{{ v.statement_code }}</span>
        <span class="text-slate-500"> · {{ new Date(v.created_at).toLocaleString() }}{{ v.reason ? ` · ${v.reason}` : '' }}</span>
      </div>
      <div v-for="v in queue.verifiedByMe" :key="v.id" class="px-4 py-3 text-xs">
        {{ $t('ui.you_905c', 'You') }} {{ v.outcome === 'verified' ? 'verified' : 'tried' }} <span class="font-mono">{{ v.wallet_statements?.statement_code }}</span>
        <span class="text-slate-500"> · {{ v.wallet_statements?.holder?.name }} · {{ new Date(v.created_at).toLocaleString() }}</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { Capacitor } from '@capacitor/core'
import { Browser } from '@capacitor/browser'
import { onMounted, reactive, ref, watch } from 'vue'

interface Code { id: string, code: string, expires_at: string, max_uses: number, uses: number, is_active: boolean }
interface Statement { id: string, statement_code: string, filter: string, period_start: string, period_end: string, format: string, codes: Code[], verifications: { outcome: string }[] }
interface VerifiedView { holder?: { name?: string }, period_start: string, period_end: string, totals?: { opening_balance?: number, closing_balance?: number, credit: number, debit: number, net: number, count: number } }

const OPTIONS = [
  { key: 'A', title: 'Statement', hint: 'Request a branded statement' },
  { key: 'B', title: 'My statements', hint: 'Download, codes, extend' },
  { key: 'C', title: 'Verify', hint: 'Check a statement ID + code' },
  { key: 'D', title: 'Queue', hint: 'Verifications, last 6 months' }
] as const
const FILTERS: Record<string, string> = {
  all: 'All transactions', gifts: 'All gifts', gifts_profile: 'Gifts from profile', gifts_post: 'Gifts from posts', gifts_veep: 'Gifts from Veeps',
  gifts_chat: 'Gifts from chats', gifts_stream: 'Gifts from live streams', deposits: 'Deposits', withdrawals: 'Withdrawals'
}
const DURATIONS = [
  { label: '1 minute', ms: 60_000 }, { label: '1 hour', ms: 3_600_000 }, { label: '24 hours', ms: 86_400_000 }, { label: '7 days', ms: 7 * 86_400_000 },
  { label: '30 days', ms: 30 * 86_400_000 }, { label: '6 months', ms: 182 * 86_400_000 }, { label: '12 months', ms: 365 * 86_400_000 }, { label: '24 months', ms: 720 * 86_400_000 }
]

const option = ref<'A' | 'B' | 'C' | 'D'>('A')
const today = new Date().toISOString().slice(0, 10)
const minDate = new Date(Date.now() - 2557 * 86_400_000).toISOString().slice(0, 10)
const form = reactive({ filter: 'all', start: new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10), end: today, format: 'pdf' })
const verifyForm = reactive({ statementCode: '', code: '' })
const statements = ref<Statement[]>([])
const durations = reactive<Record<string, number>>({})
const fees = ref({ statement: 1, verify_code: 2, extend: 1 })
const maxExternal = ref(2)
const queue = ref<{ verifiedByMe: any[], checksOnMine: any[] }>({ verifiedByMe: [], checksOnMine: [] })
const verified = ref<VerifiedView | null>(null)
const busy = ref(false)
const error = ref('')
const notice = ref('')
const fmt = (n: unknown) => Number(n ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })
const errMsg = (e: unknown) => (e as { data?: { statusMessage?: string } })?.data?.statusMessage || (e as Error)?.message || 'Something went wrong'
const codeLive = (c: Code) => c.is_active && new Date(c.expires_at).getTime() > Date.now() && c.uses < c.max_uses

async function run<T>(fn: () => Promise<T>, ok?: string) {
  busy.value = true; error.value = ''; notice.value = ''
  try { const r = await fn(); if (ok) notice.value = ok; return r } catch (e) { error.value = errMsg(e); return undefined } finally { busy.value = false }
}

async function load() {
  const r = await $fetch<{ fees: typeof fees.value, maxExternalVerifications: number, statements: Statement[] }>('/api/wallet/statements').catch(() => null)
  if (!r) return
  fees.value = r.fees; maxExternal.value = r.maxExternalVerifications; statements.value = r.statements
  for (const s of r.statements) durations[s.id] ??= 30 * 86_400_000
}
async function loadQueue() {
  const r = await $fetch<typeof queue.value>('/api/wallet/statements/verifications').catch(() => null)
  if (r) queue.value = r
}

async function requestStatement() {
  const r = await run(() => $fetch<{ statement_code: string }>('/api/wallet/statements', { method: 'POST', body: form }))
  if (!r) return
  notice.value = `Statement ${r.statement_code} is ready.`
  await load(); option.value = 'B'
  const s = statements.value.find(x => x.statement_code === r.statement_code)
  if (s) download(s, form.format as 'pdf' | 'word')
}

async function openDoc(s: Statement, format: 'pdf' | 'word') {
  // Android/iOS WebViews cannot print or save blobs: hand the PDF to the system viewer, which can print and save it.
  if (Capacitor.isNativePlatform() || format === 'word') return download(s, format)
  await run(async () => {
    const html = await $fetch<string>(`/api/wallet/statements/${s.id}/document`, { query: { format: 'html' }, responseType: 'text' })
    // Print from a hidden frame so the authenticated document never needs a public URL (works on web and in native WebViews).
    const frame = Object.assign(document.createElement('iframe'), { srcdoc: html })
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'
    frame.onload = () => { frame.contentWindow?.focus(); frame.contentWindow?.print(); setTimeout(() => frame.remove(), 60_000) }
    document.body.appendChild(frame)
  })
}

/** Real file download (PDF or Word). Native apps hand a short-lived link to the system browser, which saves it. */
async function download(s: Statement, format: 'pdf' | 'word') {
  await run(async () => {
    const { url } = await $fetch<{ url: string }>(`/api/wallet/statements/${s.id}/download-link`, { method: 'POST', body: { format } })
    if (Capacitor.isNativePlatform()) {
      const pub = useRuntimeConfig().public
      // Always an absolute https URL: a relative one would resolve inside the app bundle and 404.
      const absolute = `${String(pub.apiUrl || pub.siteUrl || 'https://viorp.com').replace(/\/$/, '')}${url}`
      // The in-app browser downloads/opens the file without leaving the app; older app builds fall back to the system browser.
      if (Capacitor.isPluginAvailable('Browser')) await Browser.open({ url: absolute, presentationStyle: 'popover' })
      else window.location.assign(absolute)
      return
    }
    const a = Object.assign(document.createElement('a'), { href: url, download: `viorp-statement-${s.statement_code}.${format === 'word' ? 'docx' : 'pdf'}` })
    document.body.appendChild(a); a.click(); a.remove()
  }, format === 'word' ? 'Word file downloading.' : 'PDF downloading.')
}

async function createCode(s: Statement) {
  const r = await run(() => $fetch(`/api/wallet/statements/${s.id}/codes`, { method: 'POST', body: { action: 'create', durationMs: durations[s.id] } }), 'Verification code created.')
  if (r) await load()
}
async function codeAction(s: Statement, c: Code, action: 'extend' | 'deactivate') {
  if (action === 'deactivate' && !confirm('Deactivate this code? It cannot be reactivated.')) return
  const r = await run(() => $fetch(`/api/wallet/statements/${s.id}/codes`, { method: 'POST', body: { action, codeId: c.id, durationMs: durations[s.id] } }), action === 'extend' ? 'Code extended.' : 'Code deactivated.')
  if (r) await load()
}
async function verify() {
  verified.value = null
  const r = await run(() => $fetch<{ statement: VerifiedView }>('/api/wallet/statements/verify', { method: 'POST', body: verifyForm }))
  if (r) verified.value = r.statement
}

watch(option, (o) => { error.value = ''; notice.value = ''; if (o === 'D') loadQueue(); if (o === 'B') load() })
onMounted(load)
</script>

<style scoped>
.field { display: block; width: 100%; margin-top: 4px; background: #020617; border: 1px solid #334155; border-radius: 10px; padding: 8px 10px; color: #f8fafc; font-size: 16px; }
.btn { padding: 6px 10px; border-radius: 8px; background: #1e293b; color: #e2e8f0; font-size: 12px; font-weight: 600; }
.btn-primary { width: 100%; padding: 10px; border-radius: 10px; background: #4f46e5; color: #fff; font-weight: 700; }
.btn:disabled, .btn-primary:disabled { opacity: .5; }
</style>
