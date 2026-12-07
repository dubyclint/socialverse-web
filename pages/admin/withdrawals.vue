<!-- ============================================================================
     FILE: /pages/admin/withdrawals.vue
     Admin review of withdrawal requests and wallet fee settings.
     ============================================================================ -->
<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'

definePageMeta({
  middleware: ['auth', 'profile-completion', 'route-guard'],
  layout: 'default'
})

useHead({ title: 'Withdrawals & fees' })

interface WithdrawalRow {
  id: string
  username: string | null
  amount: number
  status: 'pending' | 'processing' | 'successful' | 'failed'
  method: 'bank' | 'crypto' | null
  details: Record<string, string>
  fee_pewgift: number
  tax_pewgift: number
  payout_usd: number | null
  admin_note: string | null
  created_at: string
}

interface FeeSettings {
  deposit_fee_pct: number
  gift_fee_pct: number
  withdrawal_fee_pct: number
  withdrawal_tax_pct: number
  p2p_deposit_fee_pct: number
  p2p_withdrawal_fee_pct: number
  pew_usd_rate: number
  min_withdrawal_pew: number
  direct_pew_limit: number
  direct_pew_window_days: number
}

const FEE_FIELDS: { key: keyof FeeSettings, label: string }[] = [
  { key: 'deposit_fee_pct', label: 'Add funds processing fee (%)' },
  { key: 'gift_fee_pct', label: 'Gift fee (%)' },
  { key: 'withdrawal_fee_pct', label: 'Withdrawal fee on PEW balance (%)' },
  { key: 'withdrawal_tax_pct', label: 'Local tax on bank/crypto withdrawals (%)' },
  { key: 'p2p_deposit_fee_pct', label: 'P2P add funds fee (%)' },
  { key: 'p2p_withdrawal_fee_pct', label: 'P2P withdrawal fee (%)' },
  { key: 'pew_usd_rate', label: 'USD per 1 PEW' },
  { key: 'min_withdrawal_pew', label: 'Minimum withdrawal (PEW)' },
  { key: 'direct_pew_limit', label: 'Direct PEW-balance withdrawal limit (PEW per period)' },
  { key: 'direct_pew_window_days', label: 'Direct PEW limit period (days)' }
]

const direct = ref<{ warning: string, limits: { user_id: string, username: string | null, limit_pew: number }[] }>({ warning: '', limits: [] })
const directForm = reactive({ username: '', limit: null as number | null })
const directNotice = ref('')
const loadDirect = async () => { direct.value = await $fetch('/api/admin/direct-pew').catch(() => direct.value) }
const saveDirect = async (body: Record<string, unknown>) => {
  directNotice.value = ''
  try {
    await $fetch('/api/admin/direct-pew', { method: 'PUT', body })
    directNotice.value = 'Saved'
    directForm.username = ''
    directForm.limit = null
    await loadDirect()
  } catch (e) {
    directNotice.value = (e as { data?: { statusMessage?: string } }).data?.statusMessage ?? 'Could not save'
  }
}
onMounted(loadDirect)

const FILTERS = ['open', 'successful', 'failed'] as const
const filter = ref<typeof FILTERS[number]>('open')
const rows = ref<WithdrawalRow[]>([])
const notes = reactive<Record<string, string>>({})
const busyId = ref('')
const error = ref('')
const fees = ref<FeeSettings | null>(null)
const feeNotice = ref('')
const savingFees = ref(false)

const errMsg = (err: unknown, fallback: string) =>
  (err as { data?: { statusMessage?: string } })?.data?.statusMessage
  || (err as { statusMessage?: string })?.statusMessage
  || fallback

const fmt = (n: number | null) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const loadRows = async () => {
  error.value = ''
  try {
    const res = await $fetch<{ items: WithdrawalRow[] }>('/api/admin/withdrawals', { query: { status: filter.value } })
    rows.value = res.items
  } catch (err) {
    error.value = errMsg(err, 'Could not load withdrawals')
  }
}

const loadFees = async () => {
  try {
    fees.value = await $fetch<FeeSettings>('/api/admin/wallet-fees')
  } catch (err) {
    error.value = errMsg(err, 'Could not load fee settings')
  }
}

const resolve = async (row: WithdrawalRow, status: 'processing' | 'successful' | 'failed') => {
  if (status === 'failed' && !confirm(`Reject @${row.username ?? 'user'}'s withdrawal and return ${fmt(row.amount)} PEW?`)) return
  busyId.value = row.id
  error.value = ''
  try {
    await $fetch(`/api/admin/withdrawals/${row.id}`, { method: 'POST', body: { status, note: notes[row.id] || undefined } })
    await loadRows()
  } catch (err) {
    error.value = errMsg(err, 'Update failed')
  } finally {
    busyId.value = ''
  }
}

const STATEMENT_NUM = [
  { key: 'statement_fee_pew', label: 'Statement fee (PEW)' },
  { key: 'verify_code_fee_pew', label: 'Verification code fee (PEW, 30 days)' },
  { key: 'extend_fee_pew', label: 'Code extension fee (PEW)' }
] as const
const STATEMENT_TEXT = [
  { key: 'company_name', label: 'Company name' }, { key: 'hq_address', label: 'Viorp address' },
  { key: 'hq_phone', label: 'Viorp phone' }, { key: 'hq_email', label: 'Viorp email' }, { key: 'hq_contact', label: 'Other contact line' },
  { key: 'signatory_name', label: 'Staff name (signs for Viorp)' }, { key: 'signatory_position', label: 'Staff position' }
] as const
const STATEMENT_IMAGES = [
  { key: 'signature_url', label: 'Signature' }, { key: 'stamp_url', label: 'Stamp' }, { key: 'logo_url', label: 'Logo (blank = Viorp logo)' }
] as const
const SIGNATURE_INKS = [
  { hex: '#1f3c99', label: 'Blue pen (default)' }, { hex: '#0b1f5c', label: 'Dark blue' },
  { hex: '#111111', label: 'Black' }, { hex: '#0f6b3a', label: 'Green' }, { hex: '#b3121b', label: 'Red' }
] as const
const uploadingImage = ref('')
const uploadStatementImage = async (key: string, e: Event) => {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file || !statementSettings.value) return
  uploadingImage.value = key
  try {
    const form = new FormData()
    form.append('file', file)
    const res = await $fetch<{ url?: string, data?: { url?: string } }>('/api/upload', { method: 'POST', body: form })
    statementSettings.value[key] = res.url || res.data?.url || ''
  } catch (err) { error.value = errMsg(err, 'Upload failed') } finally { uploadingImage.value = '' }
}
const statementSettings = ref<Record<string, any> | null>(null)
const statementBranches = ref('')
const statementNotice = ref('')
const loadStatementSettings = async () => {
  try {
    statementSettings.value = await $fetch<Record<string, any>>('/api/admin/statement-settings')
    statementBranches.value = (statementSettings.value?.branches ?? []).join('\n')
  } catch { statementSettings.value = null }
}
const saveStatementSettings = async () => {
  if (!statementSettings.value) return
  statementNotice.value = ''
  try {
    statementSettings.value = await $fetch<Record<string, any>>('/api/admin/statement-settings', { method: 'PUT', body: { ...statementSettings.value, branches: statementBranches.value } })
    statementNotice.value = 'Saved.'
  } catch (err) { error.value = errMsg(err, 'Could not save statement settings') }
}

const saveFees = async () => {
  if (!fees.value) return
  savingFees.value = true
  feeNotice.value = ''
  error.value = ''
  try {
    fees.value = await $fetch<FeeSettings>('/api/admin/wallet-fees', { method: 'PUT', body: fees.value })
    feeNotice.value = 'Saved. New fees apply to every transaction from now on.'
  } catch (err) {
    error.value = errMsg(err, 'Could not save fees')
  } finally {
    savingFees.value = false
  }
}

watch(filter, loadRows)
onMounted(() => {
  loadRows()
  loadFees()
  loadStatementSettings()
})
</script>

<template>
  <div class="min-h-screen bg-slate-950 text-slate-100 px-4 py-6 sm:px-6">
    <div class="max-w-4xl mx-auto space-y-6">
      <header>
        <h1 class="text-xl font-bold">Withdrawals & fees</h1>
        <p class="text-xs text-slate-400 mt-1">Approve or reject withdrawal requests and set wallet fees.</p>
      </header>

      <p v-if="error" class="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">{{ error }}</p>

      <section class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-sm font-bold">Withdrawal requests</h2>
          <div class="flex gap-1 overflow-x-auto">
            <button
              v-for="f in FILTERS"
              :key="f"
              type="button"
              class="shrink-0 px-3 py-1.5 rounded-lg text-[11px] font-bold border capitalize"
              :class="filter === f ? 'bg-indigo-600 border-indigo-500' : 'bg-slate-950 border-slate-800 text-slate-400'"
              @click="filter = f"
            >
              {{ f === 'open' ? 'Pending / processing' : f }}
            </button>
          </div>
        </div>

        <p v-if="!rows.length" class="text-sm text-slate-400 py-6 text-center">No withdrawals here.</p>

        <article v-for="row in rows" :key="row.id" class="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-sm font-semibold">
              @{{ row.username ?? 'unknown' }} · {{ fmt(row.amount) }} PEW
              <span class="text-slate-400 font-normal">→ pay ${{ fmt(row.payout_usd) }}</span>
            </p>
            <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize bg-slate-800">{{ row.status }}</span>
          </div>
          <p class="text-[11px] text-slate-400">
            {{ new Date(row.created_at).toLocaleString() }} · fee {{ fmt(row.fee_pewgift) }} PEW<span v-if="row.tax_pewgift"> · tax {{ fmt(row.tax_pewgift) }} PEW</span>
          </p>
          <div class="text-[11px] text-slate-300 bg-slate-900 rounded p-2 font-mono break-all">
            <span class="uppercase font-bold text-slate-400">{{ row.method }}</span>
            <span v-for="(v, k) in row.details" :key="k"> · {{ k }}: {{ v }}</span>
          </div>
          <p v-if="row.admin_note" class="text-[11px] text-slate-400">Note: {{ row.admin_note }}</p>
          <template v-if="row.status === 'pending' || row.status === 'processing'">
            <input v-model="notes[row.id]" placeholder="Note to user (optional)" class="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1.5 text-xs">
            <div class="flex flex-wrap gap-2">
              <button v-if="row.status === 'pending'" type="button" :disabled="busyId === row.id" class="px-3 py-1.5 rounded text-xs font-bold bg-sky-600 disabled:opacity-50" @click="resolve(row, 'processing')">Mark processing</button>
              <button type="button" :disabled="busyId === row.id" class="px-3 py-1.5 rounded text-xs font-bold bg-emerald-600 disabled:opacity-50" @click="resolve(row, 'successful')">Mark paid</button>
              <button type="button" :disabled="busyId === row.id" class="px-3 py-1.5 rounded text-xs font-bold bg-red-600 disabled:opacity-50" @click="resolve(row, 'failed')">Reject &amp; refund</button>
            </div>
          </template>
        </article>
      </section>

      <section v-if="fees" class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <h2 class="text-sm font-bold">Wallet fees</h2>
        <form class="grid grid-cols-1 sm:grid-cols-2 gap-3" @submit.prevent="saveFees">
          <label v-for="field in FEE_FIELDS" :key="field.key" class="text-[11px] text-slate-400 space-y-1">
            <span>{{ field.label }}</span>
            <input v-model.number="fees[field.key]" type="number" step="any" min="0" class="w-full bg-slate-950 border border-slate-800 rounded px-2 py-2 text-sm text-white font-mono">
          </label>
          <div class="sm:col-span-2 flex items-center gap-3">
            <button type="submit" :disabled="savingFees" class="px-4 py-2 rounded-lg text-xs font-bold bg-indigo-600 disabled:opacity-50">
              {{ savingFees ? 'Saving…' : 'Save fees' }}
            </button>
            <span v-if="feeNotice" class="text-xs text-emerald-400">{{ feeNotice }}</span>
          </div>
        </form>
      </section>

      <section v-if="statementSettings" class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <h2 class="text-sm font-bold">Account statements &amp; verification</h2>
        <form class="grid grid-cols-1 sm:grid-cols-2 gap-3" @submit.prevent="saveStatementSettings">
          <label v-for="field in STATEMENT_NUM" :key="field.key" class="text-[11px] text-slate-400 space-y-1">
            <span>{{ field.label }}</span>
            <input v-model.number="statementSettings[field.key]" type="number" step="any" min="0" class="w-full bg-slate-950 border border-slate-800 rounded px-2 py-2 text-sm text-white font-mono">
          </label>
          <label v-for="field in STATEMENT_TEXT" :key="field.key" class="text-[11px] text-slate-400 space-y-1">
            <span>{{ field.label }}</span>
            <input v-model="statementSettings[field.key]" type="text" placeholder="Leave blank to hide" class="w-full bg-slate-950 border border-slate-800 rounded px-2 py-2 text-sm text-white">
          </label>
          <div v-for="img in STATEMENT_IMAGES" :key="img.key" class="text-[11px] text-slate-400 space-y-1">
            <span>{{ img.label }}</span>
            <div class="flex items-center gap-2">
              <img v-if="statementSettings[img.key]" :src="statementSettings[img.key]" :alt="img.label" class="h-12 w-20 object-contain bg-white rounded">
              <label class="px-3 py-1.5 rounded bg-slate-800 text-white cursor-pointer">
                {{ uploadingImage === img.key ? 'Uploading…' : (statementSettings[img.key] ? 'Replace' : 'Upload') }}
                <input type="file" accept="image/png,image/jpeg" class="hidden" @change="uploadStatementImage(img.key, $event)">
              </label>
              <button v-if="statementSettings[img.key]" type="button" class="px-3 py-1.5 rounded bg-rose-900/60 text-rose-200" @click="statementSettings[img.key] = ''">Remove</button>
            </div>
            <div v-if="img.key === 'signature_url'" class="flex flex-wrap items-center gap-2 pt-1">
              <span>Ink colour</span>
              <button
                v-for="ink in SIGNATURE_INKS"
                :key="ink.hex"
                type="button"
                :title="ink.label"
                :aria-label="ink.label"
                class="h-6 w-6 rounded-full border-2"
                :class="statementSettings.signature_ink === ink.hex ? 'border-white' : 'border-slate-700'"
                :style="{ background: ink.hex }"
                @click="statementSettings.signature_ink = ink.hex"
              />
              <input v-model="statementSettings.signature_ink" type="color" aria-label="Custom ink colour" class="h-6 w-8 bg-transparent">
              <span class="text-slate-500">Applied when you save.</span>
            </div>
          </div>
          <label class="sm:col-span-2 text-[11px] text-slate-400 space-y-1">
            <span>Branch contacts (one per line)</span>
            <textarea v-model="statementBranches" rows="3" class="w-full bg-slate-950 border border-slate-800 rounded px-2 py-2 text-sm text-white" />
          </label>
          <div class="sm:col-span-2 flex items-center gap-3">
            <button type="submit" class="px-4 py-2 rounded-lg text-xs font-bold bg-indigo-600">Save statement settings</button>
            <span v-if="statementNotice" class="text-xs text-emerald-400">{{ statementNotice }}</span>
          </div>
        </form>
      </section>

      <section class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
        <h2 class="text-sm font-bold">Direct PEW-balance withdrawal</h2>
        <label class="block text-[11px] text-slate-400 space-y-1">
          <span>Warning shown on every PEW balance</span>
          <textarea v-model="direct.warning" rows="2" maxlength="300" class="w-full bg-slate-950 border border-slate-800 rounded px-2 py-2 text-sm text-white" />
        </label>
        <button type="button" class="px-4 py-2 rounded-lg text-xs font-bold bg-indigo-600" @click="saveDirect({ warning: direct.warning })">Save warning</button>
        <form class="flex flex-wrap gap-2 items-end" @submit.prevent="saveDirect({ username: directForm.username, limit: directForm.limit })">
          <input v-model.trim="directForm.username" required placeholder="@username" class="bg-slate-950 border border-slate-800 rounded px-2 py-2 text-sm text-white">
          <input v-model.number="directForm.limit" type="number" min="0" step="any" placeholder="PEW limit (empty = default)" class="bg-slate-950 border border-slate-800 rounded px-2 py-2 text-sm text-white font-mono">
          <button type="submit" class="px-4 py-2 rounded-lg text-xs font-bold bg-indigo-600">Set user limit</button>
        </form>
        <p v-if="directNotice" class="text-xs text-emerald-400">{{ directNotice }}</p>
        <ul v-if="direct.limits.length" class="text-xs text-slate-300 space-y-1">
          <li v-for="l in direct.limits" :key="l.user_id" class="flex items-center gap-2">
            <span class="min-w-0 truncate">@{{ l.username ?? l.user_id }}</span>
            <span class="font-mono">{{ l.limit_pew }} PEW</span>
            <button type="button" class="text-red-400 underline" @click="saveDirect({ username: l.username, limit: null })">Remove</button>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
