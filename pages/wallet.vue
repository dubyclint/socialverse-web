<!-- ============================================================================
     FILE: /pages/wallet.vue
     PEW wallet: balance, withdrawable (earned) balance, incoming/outgoing
     history from the ledger, gift history, and withdrawal requests.
     ============================================================================ -->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'

definePageMeta({
  middleware: ['auth', 'profile-completion', 'language-check'],
  layout: 'default'
})

useHead({ title: 'Wallet' })

const router = useRouter()
// History may start on the wallet (deep link, push notification); fall back to the feed instead of leaving the app.
const goBack = () => { if (window.history.state?.back) router.back(); else void navigateTo('/feed', { replace: true }) }

interface FeeSettings {
  deposit_fee_pct: number
  gift_fee_pct: number
  withdrawal_fee_pct: number
  withdrawal_tax_pct: number
  pew_usd_rate: number
  min_withdrawal_pew: number
}

interface WalletSummary {
  balance: number
  withdrawable_pew: number
  withdrawable_usd: number
  direct?: { spare_pew: number, allowance_pew: number, limit_pew: number, window_days: number, usd: number, warning: string }
  is_locked: boolean
  totals: { added_funds: number, gifts_received: number, other_incoming: number, outgoing: number, fees: number }
  fees: FeeSettings
}

interface HistoryItem {
  id: string
  label: string
  kind: string
  direction: 'in' | 'out'
  amount: number
  state: 'successful' | 'pending' | 'processing' | 'failed'
  counterpart: string | null
  detail: string | null
  created_at: string
}

const TABS = ['History', 'Gifts', 'Withdraw', 'Statement & Verify'] as const
type Tab = typeof TABS[number]

const route = useRoute()
const { cashRain } = useCelebrate()
const { hideBalance, toggleHideBalance } = useBalanceVisibility()

const requestedTab = TABS.find(t => t.toLowerCase().startsWith(String(route.query.tab ?? '-').toLowerCase()))
const activeTab = ref<Tab>(requestedTab ?? 'History')

const summary = ref<WalletSummary | null>(null)
const history = ref<HistoryItem[]>([])
const gifts = ref<HistoryItem[]>([])
const isLoading = ref(true)
const loadError = ref('')
const depositNotice = ref('')

const withdrawForm = reactive({
  method: 'bank' as 'bank' | 'crypto',
  amount: null as number | null,
  bank_name: '',
  account_number: '',
  account_name: '',
  network: '',
  address: '',
  country: '',
  currency: 'USD',
  note: '',
  agree: false,
  usePew: false
})
const kycState = ref<{ kyc: { status: string, legal_name: string | null }, privileged: boolean, user_id: string } | null>(null)
const kycLocked = computed(() => !kycState.value?.privileged && kycState.value?.kyc.status === 'verified')
const kycNeeded = computed(() => Boolean(kycState.value) && !kycState.value?.privileged && kycState.value?.kyc.status !== 'verified')
const kycLink = computed(() => `/profile/${kycState.value?.user_id ?? ''}#kyc`)
onMounted(() => {
  $fetch<NonNullable<typeof kycState.value>>('/api/kyc/status').then((s) => {
    kycState.value = s
    if (!s.privileged && s.kyc.status === 'verified' && s.kyc.legal_name) withdrawForm.account_name = s.kyc.legal_name
  }).catch(() => {})
})
const currencies = ref<{ code: string, kind: string, display_name: string, reference_rate: number }[]>([])
const localPayout = computed(() => {
  const c = currencies.value.find(x => x.code === withdrawForm.currency)
  return c && Number(c.reference_rate) > 0 ? withdrawPreview.value.usd / Number(c.reference_rate) : null
})
const withdrawError = ref('')
const withdrawNotice = ref('')
const isWithdrawing = ref(false)
const showDirectWarning = ref(false)
// The PEW limit warning only appears at 80%+ of the period limit used, or when a request is above the limit,
// then hides itself after a few seconds until those conditions occur again.
const directUsedPct = computed(() => {
  const d = summary.value?.direct
  if (!d || d.limit_pew <= 0) return 0
  return Math.min(100, Math.max(0, (d.limit_pew - d.allowance_pew) / d.limit_pew * 100))
})
const overDirectLimit = computed(() => {
  const s = summary.value
  const amount = Number(withdrawForm.amount) || 0
  if (!s?.direct || amount <= s.withdrawable_usd) return false
  return amount - s.withdrawable_usd > s.direct.usd
})
const directLimitAlert = computed(() => !!summary.value?.direct && (directUsedPct.value >= 80 || overDirectLimit.value))
let directWarnTimer: ReturnType<typeof setTimeout> | null = null
const flashDirectWarning = () => {
  showDirectWarning.value = true
  if (directWarnTimer) clearTimeout(directWarnTimer)
  directWarnTimer = setTimeout(() => { showDirectWarning.value = false }, 6000)
}
const hideDirectWarning = () => {
  showDirectWarning.value = false
  if (directWarnTimer) { clearTimeout(directWarnTimer); directWarnTimer = null }
}
watch(directLimitAlert, (on) => { if (on) flashDirectWarning(); else hideDirectWarning() }, { immediate: true })
watch(overDirectLimit, (over) => { if (over) flashDirectWarning() })
onBeforeUnmount(() => { if (directWarnTimer) clearTimeout(directWarnTimer) })

const fmt = (value: number, dp = 2) => Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp })
const formatDate = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })

const STATE_CLASS: Record<HistoryItem['state'], string> = {
  successful: 'bg-emerald-500/15 text-emerald-400',
  pending: 'bg-amber-500/15 text-amber-400',
  processing: 'bg-sky-500/15 text-sky-400',
  failed: 'bg-red-500/15 text-red-400'
}

const withdrawPreview = computed(() => {
  const fees = summary.value?.fees
  const amount = Number(withdrawForm.amount) || 0
  if (!fees) return { tax: 0, usd: 0 }
  const tax = amount * fees.withdrawal_tax_pct / 100
  return { tax, usd: amount - tax }
})

const loadWallet = async () => {
  loadError.value = ''
  try {
    const [s, h, g] = await Promise.all([
      $fetch<WalletSummary>('/api/wallet/summary'),
      $fetch<{ items: HistoryItem[] }>('/api/wallet/history'),
      $fetch<{ items: HistoryItem[] }>('/api/wallet/history', { query: { filter: 'gifts' } })
    ])
    if (!currencies.value.length) {
      $fetch<{ assets: typeof currencies.value }>('/api/p2p/assets').then((r) => { currencies.value = r.assets }).catch(() => {})
    }
    summary.value = s
    history.value = h.items
    gifts.value = g.items
  } catch (err) {
    loadError.value = (err as { statusMessage?: string })?.statusMessage || 'Could not load your wallet. Pull to refresh or try again.'
  } finally {
    isLoading.value = false
  }
}

const submitWithdrawal = async () => {
  withdrawError.value = ''
  withdrawNotice.value = ''
  const amount = Number(withdrawForm.amount)
  if (!amount || amount <= 0) {
    withdrawError.value = 'Enter an amount'
    return
  }
  if (!withdrawForm.agree) {
    withdrawError.value = 'Tick the box to accept the terms'
    return
  }
  const directUsd = withdrawForm.usePew ? (summary.value?.direct?.usd ?? 0) : 0
  if (summary.value && amount > summary.value.withdrawable_usd + directUsd) {
    if (overDirectLimit.value) flashDirectWarning()
    withdrawError.value = 'Amount is more than your withdrawable balance'
    return
  }
  const details = withdrawForm.method === 'bank'
    ? { bank_name: withdrawForm.bank_name, account_number: withdrawForm.account_number, account_name: withdrawForm.account_name, country: withdrawForm.country }
    : { network: withdrawForm.network, address: withdrawForm.address }

  isWithdrawing.value = true
  try {
    await $fetch('/api/wallet/withdraw', { method: 'POST', body: { amount, method: withdrawForm.method, details: { ...details, currency: withdrawForm.currency, note: withdrawForm.note }, agree_terms: withdrawForm.agree, use_pew_balance: withdrawForm.usePew } })
    withdrawNotice.value = 'Withdrawal sent for admin approval. You can follow its status in History.'
    withdrawForm.amount = null
    await loadWallet()
  } catch (err) {
    withdrawError.value = (err as { statusMessage?: string, data?: { statusMessage?: string } })?.data?.statusMessage
      || (err as { statusMessage?: string })?.statusMessage
      || 'Withdrawal failed'
  } finally {
    isWithdrawing.value = false
  }
}

const reviewReturnedDeposit = async (depositId: string) => {
  try {
    const response = await $fetch<{ data: { status: string, credited_pewgift: number } }>(`/api/wallet/deposit/${depositId}`)
    if (response.data.status === 'SETTLED') {
      cashRain()
      depositNotice.value = `Payment successful — ${fmt(response.data.credited_pewgift)} PEW added to your wallet.`
    } else if (response.data.status === 'FAILED') {
      depositNotice.value = 'The payment failed. No money was taken from your wallet.'
    } else {
      depositNotice.value = 'Payment is processing. Your balance updates as soon as the provider confirms it.'
    }
    await loadWallet()
  } catch {
    depositNotice.value = ''
  }
}

// New gifts stay marked as unopened (wallet tab dot) until the user opens them here.
const { gifts: unopenedGifts, markGiftsSeen } = useUnreadCounts()
const openGifts = () => {
  cashRain()
  void markGiftsSeen()
  void loadWallet()
  activeTab.value = 'Gifts'
  document.getElementById('wallet-history')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

onMounted(() => {
  void useUnreadCounts().refresh()
  loadWallet()
  if (typeof route.query.deposit === 'string') reviewReturnedDeposit(route.query.deposit)
})
</script>

<template>
  <div class="min-h-screen bg-slate-950 text-slate-100 px-4 py-6 sm:px-6">
    <div class="max-w-3xl mx-auto space-y-5">
      <nav class="wallet-nav flex items-center gap-2 text-sm">
        <button type="button" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700" :aria-label="$t('ui.back_b52b', 'Back')" @click="goBack">{{ $t('ui.back_c32a', '← Back') }}</button>
        <NuxtLink to="/feed" prefetch class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700">{{ $t('ui.home_ffd0', '🏠 Home') }}</NuxtLink>
      </nav>
      <header class="flex items-center justify-between gap-3">
        <div class="min-w-0">
          <h1 class="text-xl font-bold">{{ $t('wallet.title') }}</h1>
          <p class="text-xs text-slate-400 mt-1">{{ $t('wallet.subtitle') }}</p>
        </div>
        <NuxtLink to="/add-funds" class="shrink-0 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-4 py-2.5 rounded-lg">
          {{ $t('wallet.addFunds') }}
        </NuxtLink>
      </header>

      <button v-if="unopenedGifts > 0" type="button" class="w-full flex items-center justify-between gap-3 text-left text-sm font-bold text-amber-100 bg-gradient-to-r from-amber-500/25 to-pink-600/25 border border-amber-400/40 rounded-xl px-4 py-3" @click="openGifts">
        <span>🎁 {{ unopenedGifts === 1 ? 'You received a new gift' : `You received ${unopenedGifts} new gifts` }}</span>
        <span class="shrink-0 bg-amber-400 text-slate-950 text-xs px-3 py-1.5 rounded-lg">{{ $t('ui.open_cf9b', 'Open') }}</span>
      </button>
      <p v-if="depositNotice" class="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">
        {{ depositNotice }}
      </p>
      <p v-if="loadError" class="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
        {{ loadError }}
      </p>
      <p v-if="summary?.is_locked" class="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
        {{ $t('wallet.locked') }}
      </p>

      <div v-if="isLoading" class="text-sm text-slate-400 py-10 text-center">{{ $t('wallet.loading') }}</div>

      <template v-else-if="summary">
        <section class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="bg-gradient-to-br from-indigo-600/30 to-slate-900 border border-indigo-500/30 rounded-xl p-4">
            <span class="text-[11px] text-slate-300 font-semibold uppercase tracking-wide">{{ $t('wallet.totalBalance') }} <button type="button" class="ml-1 align-middle opacity-75 hover:opacity-100" :aria-label="hideBalance ? 'Show balance' : 'Hide balance'" :aria-pressed="hideBalance" @click="toggleHideBalance"><Icon :name="hideBalance ? 'eye-off' : 'eye'" size="14" /></button></span>
            <button v-if="summary.direct && directLimitAlert && showDirectWarning" type="button" class="pew-warn open" aria-expanded="true" :aria-label="$t('ui.dismiss_pew_withdrawal_limit_war_a2b9', 'Dismiss PEW withdrawal limit warning')" @click="hideDirectWarning">
              <svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true"><path fill="currentColor" d="M12 2 1 21h22L12 2zm1 15h-2v-2h2v2zm0-4h-2V9h2v4z" /></svg>
              <span>{{ $t('ui.limit_24d9', 'Limit') }}</span>
            </button>
            <Transition name="pew-note">
              <div v-if="showDirectWarning && directLimitAlert && summary.direct" class="pew-note" role="alert">
                <p>{{ summary.direct.warning }}</p>
                <div class="pew-meter"><span :style="{ width: `${Math.min(100, (summary.direct.allowance_pew / Math.max(1, summary.direct.limit_pew)) * 100)}%` }" /></div>
                <small>{{ Math.round(directUsedPct) }}{{ $t('ui.used_f163', '% used ·') }} {{ fmt(summary.direct.allowance_pew) }} / {{ fmt(summary.direct.limit_pew) }} {{ $t('ui.pew_left_9e88', 'PEW left ·') }} {{ summary.direct.window_days }}{{ $t('ui.day_period_0ba6', '-day period') }}</small>
              </div>
            </Transition>
            <p class="text-2xl font-bold mt-1 font-mono">{{ hideBalance ? '••••' : fmt(summary.balance) }} <span class="text-sm text-slate-300">{{ $t('ui.pew_b56e', 'PEW') }}</span></p>
          </div>
          <div class="bg-gradient-to-br from-emerald-600/25 to-slate-900 border border-emerald-500/30 rounded-xl p-4">
            <span class="text-[11px] text-slate-300 font-semibold uppercase tracking-wide">{{ $t('wallet.withdrawableBalance') }} <button type="button" class="ml-1 align-middle opacity-75 hover:opacity-100" :aria-label="hideBalance ? 'Show balance' : 'Hide balance'" :aria-pressed="hideBalance" @click="toggleHideBalance"><Icon :name="hideBalance ? 'eye-off' : 'eye'" size="14" /></button></span>
            <p class="text-2xl font-bold mt-1 font-mono">${{ hideBalance ? '••••' : fmt(summary.withdrawable_usd) }}</p>
            <p class="text-[11px] text-slate-400 mt-1">
              {{ $t('ui.from_3f66', 'From') }} {{ hideBalance ? '••••' : fmt(summary.withdrawable_pew) }} {{ $t('ui.pew_earned_after_the_196d', 'PEW earned, after the') }} {{ summary.fees.withdrawal_fee_pct }}{{ $t('ui.withdrawal_fee_no_further_fee_wh_85d9', '% withdrawal fee. No further fee when you withdraw') }}<span v-if="summary.fees.withdrawal_tax_pct">{{ $t('ui.bank_and_crypto_pay_2afd', '; bank and crypto pay') }} {{ summary.fees.withdrawal_tax_pct }}{{ $t('ui.local_tax_0e72', '% local tax') }}</span>.
            </p>
          </div>
        </section>

        <section class="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div class="bg-slate-900 border border-slate-800 rounded-lg p-3">
            <span class="text-[10px] text-slate-400 uppercase tracking-wide">{{ $t('ui.funds_added_5d2c', 'Funds added') }}</span>
            <p class="text-sm font-bold font-mono text-emerald-400">+{{ fmt(summary.totals.added_funds) }}</p>
          </div>
          <div class="bg-slate-900 border border-slate-800 rounded-lg p-3">
            <span class="text-[10px] text-slate-400 uppercase tracking-wide">{{ $t('ui.gifts_received_bf3d', 'Gifts received') }}</span>
            <p class="text-sm font-bold font-mono text-emerald-400">+{{ fmt(summary.totals.gifts_received) }}</p>
          </div>
          <div class="bg-slate-900 border border-slate-800 rounded-lg p-3">
            <span class="text-[10px] text-slate-400 uppercase tracking-wide">{{ $t('ui.other_incoming_4c1f', 'Other incoming') }}</span>
            <p class="text-sm font-bold font-mono text-emerald-400">+{{ fmt(summary.totals.other_incoming) }}</p>
          </div>
          <div class="bg-slate-900 border border-slate-800 rounded-lg p-3">
            <span class="text-[10px] text-slate-400 uppercase tracking-wide">{{ $t('ui.outgoing_bd2d', 'Outgoing') }}</span>
            <p class="text-sm font-bold font-mono text-rose-400">-{{ fmt(summary.totals.outgoing) }}</p>
          </div>
        </section>
        <p class="text-[11px] text-slate-500">
          {{ $t('ui.fees_paid_ee32', 'Fees paid:') }} {{ fmt(summary.totals.fees) }} {{ $t('ui.pew_add_funds_d338', 'PEW · Add funds') }} {{ summary.fees.deposit_fee_pct }}{{ $t('ui.gifts_408b', '% · Gifts') }} {{ summary.fees.gift_fee_pct }}{{ $t('ui.withdrawal_91d2', '% · Withdrawal') }} {{ summary.fees.withdrawal_fee_pct }}{{ $t('ui.funds_added_by_card_bank_or_cryp_b50d', '%. Funds added by card, bank or crypto can be spent but not withdrawn; gifts received, P2P and escrow earnings can.') }}
        </p>

        <nav class="flex gap-2 overflow-x-auto scrollbar-none pb-1">
          <button
            v-for="tab in TABS"
            :key="tab"
            type="button"
            class="shrink-0 px-4 py-2 rounded-lg text-xs font-bold border transition-colors"
            :class="activeTab === tab ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'"
            @click="activeTab = tab"
          >
            {{ tab }}
          </button>
        </nav>

        <section v-if="activeTab === 'History' || activeTab === 'Gifts'" id="wallet-history" class="bg-slate-900 border border-slate-800 rounded-xl divide-y divide-slate-800">
          <p v-if="!(activeTab === 'Gifts' ? gifts : history).length" class="text-sm text-slate-400 p-6 text-center">
            {{ activeTab === 'Gifts' ? 'No gifts sent or received yet.' : 'No transactions yet.' }}
          </p>
          <div
            v-for="item in (activeTab === 'Gifts' ? gifts : history)"
            :key="item.id"
            class="flex items-center gap-3 px-4 py-3"
          >
            <div
              class="w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-sm font-bold"
              :class="item.direction === 'in' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'"
            >
              {{ item.direction === 'in' ? '↓' : '↑' }}
            </div>
            <div class="min-w-0 flex-1">
              <p class="text-sm font-semibold truncate">
                {{ item.label }}<span v-if="item.counterpart" class="text-slate-400 font-normal"> · {{ item.direction === 'in' ? 'from' : 'to' }} @{{ item.counterpart }}</span>
              </p>
              <p class="text-[11px] text-slate-500 truncate">
                {{ formatDate(item.created_at) }}<span v-if="item.detail"> · {{ item.detail }}</span>
              </p>
            </div>
            <div class="text-right shrink-0">
              <p class="text-sm font-bold font-mono" :class="item.direction === 'in' ? 'text-emerald-400' : 'text-rose-400'">
                {{ item.direction === 'in' ? '+' : '-' }}{{ fmt(item.amount) }}
              </p>
              <span class="inline-block mt-0.5 text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize" :class="STATE_CLASS[item.state]">
                {{ item.state }}
              </span>
            </div>
          </div>
        </section>

        <section v-if="activeTab === 'Withdraw'" class="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <NuxtLink to="/p2p?mode=withdraw" class="flex items-center gap-3 p-3 rounded-xl border border-indigo-500/60 bg-indigo-600/10 hover:bg-indigo-600/20">
            <span class="text-xl flex-shrink-0">🤝</span>
            <span class="flex-1 min-w-0">
              <span class="block text-sm font-bold text-white">{{ $t('ui.withdraw_via_p2p_seller_42be', 'Withdraw via P2P seller') }}</span>
              <span class="block text-[11px] text-slate-400 truncate">{{ $t('ui.any_currency_seller_pays_your_ac_f9e2', 'Any currency · seller pays your account · PEW held in escrow until you confirm') }}</span>
            </span>
            <span class="text-indigo-300 text-sm flex-shrink-0">→</span>
          </NuxtLink>
          <div>
            <h2 class="text-sm font-bold">{{ $t('wallet.requestWithdrawal') }}</h2>
            <p class="text-[11px] text-slate-400 mt-1">
              {{ $t('ui.available_befa', 'Available: $') }}{{ fmt(summary.withdrawable_usd) }} {{ $t('ui.withdrawal_fee_already_taken_min_f9b5', '(withdrawal fee already taken). Minimum $') }}{{ summary.fees.min_withdrawal_pew }}{{ $t('ui.an_admin_reviews_every_request_a7b0', '. An admin reviews every request.') }}
            </p>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <button
              v-for="m in (['bank', 'crypto'] as const)"
              :key="m"
              type="button"
              class="py-2.5 rounded-lg text-xs font-bold border capitalize"
              :class="withdrawForm.method === m ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-slate-950 border-slate-800 text-slate-400'"
              @click="withdrawForm.method = m"
            >
              {{ m === 'bank' ? 'Bank account' : 'Crypto wallet' }}
            </button>
          </div>

          <form class="space-y-3" @submit.prevent="submitWithdrawal">
            <template v-if="withdrawForm.method === 'bank'">
              <input v-model.trim="withdrawForm.bank_name" required :placeholder="$t('ui.bank_name_6d83', 'Bank name')" class="wallet-input">
              <input v-model.trim="withdrawForm.account_number" required inputmode="numeric" :placeholder="$t('ui.account_number_iban_68e5', 'Account number / IBAN')" class="wallet-input">
              <div class="relative">
                <input v-model.trim="withdrawForm.account_name" required :readonly="kycLocked" :placeholder="$t('ui.account_holder_name_be3e', 'Account holder name')" class="wallet-input" :class="{ 'opacity-70': kycLocked }">
                <NuxtLink v-if="kycNeeded" :to="kycLink" class="kyc-tick absolute right-2 top-1/2 -translate-y-1/2">{{ $t('ui.kyc_verify_a2b8', 'KYC verify') }}</NuxtLink>
              </div>
              <input v-model.trim="withdrawForm.country" :placeholder="$t('ui.country_optional_0bf7', 'Country (optional)')" class="wallet-input">
            </template>
            <template v-else>
              <input v-model.trim="withdrawForm.network" required :placeholder="$t('ui.network_e_g_usdt_trc20_btc_ec01', 'Network (e.g. USDT-TRC20, BTC)')" class="wallet-input">
              <input v-model.trim="withdrawForm.address" required :placeholder="$t('ui.wallet_address_d660', 'Wallet address')" class="wallet-input font-mono">
            </template>
            <select v-model="withdrawForm.currency" class="wallet-input" :aria-label="$t('ui.payout_currency_03a7', 'Payout currency')">
              <option v-if="!currencies.length" value="USD">{{ $t('ui.usd_us_dollar_4450', 'USD · US Dollar') }}</option>
              <option v-for="c in currencies" :key="c.code" :value="c.code">{{ c.code }} · {{ c.display_name }}</option>
            </select>
            <input v-model.number="withdrawForm.amount" type="number" min="0" step="0.01" required :placeholder="$t('ui.amount_in_usd_87fe', 'Amount in USD')" class="wallet-input font-mono">
            <Transition name="pew-note">
              <p v-if="overDirectLimit && showDirectWarning && summary.direct" class="pew-inline" role="alert">
                {{ $t('ui.above_your_pew_withdrawal_limit__20ab', 'Above your PEW withdrawal limit: at most $') }}{{ fmt(summary.withdrawable_usd + summary.direct.usd) }} {{ $t('ui.right_now_2b79', 'right now (') }}{{ fmt(summary.direct.allowance_pew) }} {{ $t('ui.of_de04', 'of') }} {{ fmt(summary.direct.limit_pew) }} {{ $t('ui.pew_left_this_434e', 'PEW left this') }} {{ summary.direct.window_days }}{{ $t('ui.day_period_45a6', '-day period).') }}
              </p>
            </Transition>
            <textarea v-model="withdrawForm.note" maxlength="500" rows="2" :placeholder="$t('ui.note_optional_any_other_informat_172a', 'Note (optional): any other information for the payout')" class="wallet-input" />
            <label v-if="summary.direct && summary.direct.usd > 0" class="flex items-start gap-2 text-[11px] text-amber-300 leading-snug">
              <input v-model="withdrawForm.usePew" type="checkbox" class="tiny-check">
              <span>{{ $t('ui.also_use_my_pew_balance_up_to_4c7c', 'Also use my PEW balance (up to $') }}{{ fmt(summary.direct.usd) }} {{ $t('ui.after_the_1064', 'after the') }} {{ summary.fees.gift_fee_pct }}{{ $t('ui.gift_and_854c', '% gift and') }} {{ summary.fees.withdrawal_fee_pct }}{{ $t('ui.withdrawal_fees_ae13', '% withdrawal fees).') }}</span>
            </label>

            <div v-if="withdrawForm.amount" class="text-[11px] text-slate-400 bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-1">
              <p>{{ $t('ui.no_further_withdrawal_fee_your_w_2565', 'No further withdrawal fee: your withdrawable balance already has it taken off.') }}</p>
              <p v-if="summary.fees.withdrawal_tax_pct">{{ $t('ui.local_tax_19a1', 'Local tax (') }}{{ summary.fees.withdrawal_tax_pct }}%): -${{ fmt(withdrawPreview.tax) }}</p>
              <p class="text-slate-200 font-semibold">{{ $t('ui.you_receive_33a7', 'You receive: $') }}{{ fmt(withdrawPreview.usd) }}<span v-if="localPayout !== null && withdrawForm.currency !== 'USD'"> ≈ {{ fmt(localPayout) }} {{ withdrawForm.currency }}</span></p>
            </div>

            <label class="flex items-start gap-2 text-[11px] text-slate-400 leading-snug">
              <input v-model="withdrawForm.agree" type="checkbox" class="tiny-check">
              <span>{{ $t('ui.i_agree_to_the_fdd9', 'I agree to the') }} <NuxtLink to="/terms-and-policy" class="text-indigo-400 underline">{{ $t('ui.terms_conditions_d35f', 'Terms & Conditions') }}</NuxtLink>{{ $t('ui.viorp_is_not_liable_for_any_dama_f99f', '. Viorp is not liable for any damage or loss resulting from wrong information I provide.') }}</span>
            </label>
            <p v-if="withdrawError" class="text-xs text-red-400">{{ withdrawError }}</p>
            <p v-if="withdrawNotice" class="text-xs text-emerald-400">{{ withdrawNotice }}</p>

            <button
              type="submit"
              :disabled="isWithdrawing || summary.is_locked || (summary.withdrawable_usd <= 0 && !(withdrawForm.usePew && summary.direct?.usd))"
              class="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-sm py-3 rounded-lg"
            >
              {{ isWithdrawing ? 'Sending…' : 'Send for approval' }}
            </button>
          </form>
        </section>

        <WalletStatementVerify v-if="activeTab === 'Statement & Verify'" />
      </template>
    </div>
  </div>
</template>

<style scoped>
.pew-warn { display: inline-flex; align-items: center; gap: 3px; margin-left: 6px; padding: 1px 7px 1px 5px; border-radius: 999px; border: 1px solid rgba(250, 204, 21, .35); background: rgba(250, 204, 21, .12); color: #fde047; font-size: 10px; font-weight: 600; letter-spacing: .02em; line-height: 14px; vertical-align: middle; cursor: pointer; transition: background .15s, border-color .15s; }
.pew-warn:hover, .pew-warn.open { background: rgba(250, 204, 21, .22); border-color: rgba(250, 204, 21, .6); }
.pew-note { margin-top: 8px; padding: 8px 10px; border-radius: 10px; border-left: 3px solid #facc15; background: rgba(15, 23, 42, .7); backdrop-filter: blur(6px); }
.pew-note p { margin: 0 0 6px; font-size: 11px; line-height: 1.4; color: #e2e8f0; }
.pew-note small { display: block; margin-top: 4px; font-size: 10px; color: #94a3b8; }
.pew-meter { height: 4px; border-radius: 999px; background: rgba(148, 163, 184, .2); overflow: hidden; }
.pew-meter span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #facc15, #f59e0b); transition: width .4s ease; }
.pew-inline { margin: 0; padding: 6px 9px; border-radius: 8px; border-left: 3px solid #f87171; background: rgba(127, 29, 29, .25); color: #fecaca; font-size: 11px; line-height: 1.4; }
.pew-note-enter-active, .pew-note-leave-active { transition: opacity .15s ease, transform .15s ease; }
.pew-note-enter-from, .pew-note-leave-to { opacity: 0; transform: translateY(-4px); }
.kyc-tick { padding: 0 5px; border-radius: 999px; background: #dc2626; color: #fff; font-size: 9px; line-height: 14px; font-weight: 700; text-decoration: none; animation: kyc-tickle 1.6s ease-in-out infinite; }
@keyframes kyc-tickle { 0%, 80%, 100% { transform: translateY(-50%) rotate(0) } 85% { transform: translateY(-50%) rotate(-8deg) } 90% { transform: translateY(-50%) rotate(8deg) } }
.tiny-check {
  appearance: none;
  -webkit-appearance: none;
  flex-shrink: 0;
  width: 12px !important;
  height: 12px !important;
  min-height: 12px !important;
  margin-top: 2px;
  border: 1px solid #475569;
  border-radius: 3px;
  background: #020617;
  cursor: pointer;
}
.tiny-check:checked {
  background: #6366f1 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Cpath d='M2.5 6.2 5 8.5l4.5-5' stroke='white' stroke-width='1.8' fill='none'/%3E%3C/svg%3E") center/10px no-repeat;
  border-color: #6366f1;
}
.wallet-input {
  width: 100%;
  background: #020617;
  border: 1px solid #1e293b;
  border-radius: 0.5rem;
  padding: 0.625rem 0.75rem;
  font-size: 0.8125rem;
  color: #fff;
}
.wallet-input:focus {
  outline: none;
  border-color: #6366f1;
}
</style>
