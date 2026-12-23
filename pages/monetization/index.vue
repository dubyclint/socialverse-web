```vue
<template>
  <div class="min-h-screen bg-[#0a0a0a] text-white">
    <div class="mx-auto max-w-4xl px-6 py-12">
      <!-- Header -->
      <header class="mb-10">
        <h1 class="text-3xl font-bold tracking-tight md:text-4xl">
          {{ $t('ui.monetization_portal_requirements_ff4e', 'Monetization Portal: Requirements & Terms of Service') }}
        </h1>
        <p class="mt-4 max-w-3xl text-[15px] leading-relaxed text-zinc-400">
          {{ $t('ui.welcome_to_the_creator_monetizat_6ba8', 'Welcome to the Creator Monetization Program. To unlock payouts and withdrawal capabilities, your account must comply with our application ecosystem health, safety, and engagement rules.') }}
        </p>
      </header>

      <!-- Overall -->
      <section class="mb-6 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 md:p-6">
        <div v-if="prog" class="flex flex-col gap-2">
          <div class="flex items-baseline justify-between gap-2">
            <h2 class="text-lg font-semibold">
              {{ $t('ui.your_eligibility_d5ff', 'Your eligibility') }}
            </h2>
            <span
              class="text-sm font-bold"
              :class="overall >= prog.passPct ? 'text-emerald-400' : 'text-amber-400'"
            >
              {{ overall }}% · {{ metCount }}/{{ allCriteria.length }} {{ $t('ui.met_ceaf', 'met') }}
            </span>
          </div>

          <div class="relative h-2.5 overflow-hidden rounded-full bg-zinc-800">
            <div
              class="h-full"
              :class="overall >= prog.passPct ? 'bg-emerald-500' : 'bg-amber-500'"
              :style="{ width: `${overall}%` }"
            />
            <div
              class="absolute inset-y-0 w-0.5 bg-white/70"
              :style="{ left: `${prog.passPct}%` }"
            />
          </div>

          <p class="text-[12.5px] text-zinc-400">
            {{ $t('ui.you_need_67f1', 'You need') }}
            {{ prog.passPct }}{{ $t('ui.of_the_requirements_below_to_req_93d3', '% of the requirements below to request a payout.') }}
            <span v-if="prog.waived" class="font-semibold text-emerald-400">
              {{ $t('ui.an_admin_waiver_is_active_on_you_f8d9', 'An admin waiver is active on your account.') }}
            </span>
          </p>
        </div>

        <p v-else-if="progErr" class="text-sm text-zinc-500">
          {{ progErr }}
        </p>

        <p v-else class="text-sm text-zinc-500">
          {{ $t('ui.loading_your_progress_be61', 'Loading your progress…') }}
        </p>
      </section>

      <!-- Core Legal -->
      <section class="mb-8 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6 md:p-8">
        <h2 class="mb-6 flex items-center gap-2 text-lg font-semibold">
          <span aria-hidden="true">⚖️</span>
          {{ $t('ui.core_legal_terms_conditions_da24', 'Core Legal Terms & Conditions') }}
        </h2>

        <div class="space-y-5 text-[14.5px] leading-relaxed">
          <div v-for="(term, index) in LEGAL" :key="term.key" class="flex gap-3">
            <span class="font-bold text-zinc-200">{{ index + 1 }}.</span>
            <div class="min-w-0 flex-1">
              <span class="font-semibold text-white">{{ term.title }}:</span>
              <span class="text-zinc-400"> {{ term.text }}</span>
              <ProgressRow v-if="byKey[term.key]" :c="byKey[term.key]!" />
            </div>
          </div>
        </div>
      </section>

      <!-- Veep views -->
      <section class="mb-8 rounded-2xl border border-zinc-800 bg-zinc-900/30 p-6 md:p-8">
        <h2 class="mb-2 text-lg font-semibold">
          {{ $t('ui.veep_views_requirement_2ca1', 'Veep views requirement') }}
        </h2>
        <p class="mb-4 text-[13.5px] leading-relaxed text-zinc-400">
          {{ veep ? veep.target.toLocaleString() : '200,000' }}
          {{ $t('ui.engaged_views_in_5086', 'engaged views in') }}
          {{ veep?.days ?? 30 }}
          {{ $t('ui.days_from_authentic_original_vid_7cfb', "days from authentic, original videos. Copyrighted videos don't count and clipped videos are reviewed. Standard views (") }}
          {{ veep?.thresholds.standard_s ?? 5 }}{{ $t('ui.s_don_t_count_only_engaged_views_38a5', "s) don't count; only engaged views (") }}
          {{ veep?.thresholds.engaged_s ?? 25 }}{{ $t('ui.s_or_watched_to_the_end_do_4a85', 's or watched to the end) do.') }}
        </p>

        <div v-if="veep">
          <div class="mb-1 flex justify-between text-sm">
            <span>
              {{ veep.engaged.toLocaleString() }} / {{ veep.target.toLocaleString() }}
              {{ $t('ui.engaged_views_835b', 'engaged views') }}
            </span>
            <span>{{ veep.progress }}%</span>
          </div>
          <div class="h-2 overflow-hidden rounded-full bg-zinc-800">
            <div class="h-full bg-emerald-500" :style="{ width: `${veep.progress}%` }" />
          </div>
          <p class="mt-2 text-[12px] text-zinc-500">
            {{ $t('ui.standard_views_in_the_same_perio_0692', 'Standard views in the same period (not counted):') }}
            {{ veep.standard.toLocaleString() }}
          </p>
        </div>

        <p v-else class="text-sm text-zinc-500">
          {{ $t('ui.sign_in_to_see_your_progress_4108', 'Sign in to see your progress.') }}
        </p>
      </section>

      <!-- Eligibility Progress -->
      <section class="mb-8 rounded-2xl border border-zinc-800 bg-zinc-900/30 p-6 md:p-8">
        <h2 class="mb-2 text-lg font-semibold">
          {{ $t('ui.monetization_eligibility_progres_3e22', 'Monetization Eligibility Progress') }}
        </h2>
        <p class="mb-6 text-[13.5px] leading-relaxed text-zinc-400">
          {{ $t('ui.our_system_runs_automated_backgr_6a58', 'Our system runs automated background checks tracking your feature usage. You must fulfill a minimum of') }}
          {{ prog?.passPct ?? 70 }}{{ $t('ui.global_app_feature_use_to_submit_23d7', '% global app feature use to submit a payout request. The Admin Team holds strict override privileges and can manually waive any or all requirements for your profile.') }}
        </p>

        <div class="mb-6">
          <h3 class="mb-3 flex items-center gap-2 text-[14px] font-semibold text-emerald-400">
            <span class="inline-block h-3 w-3 rounded-sm bg-emerald-400" aria-hidden="true" />
            {{ $t('ui.fulfilled_criteria_passed_automa_95b1', 'Fulfilled Criteria (Passed Automated Checks)') }}
          </h3>
          <ul class="space-y-4">
            <li v-for="criterion in fulfilled" :key="criterion.key">
              <ProgressRow :c="criterion" titled />
            </li>
            <li v-if="prog && !fulfilled.length" class="text-sm text-zinc-500">
              {{ $t('ui.none_yet_36a9', 'None yet.') }}
            </li>
          </ul>
        </div>

        <div>
          <h3 class="mb-3 flex items-center gap-2 text-[14px] font-semibold text-amber-400">
            <span class="inline-block h-3 w-3 rounded-sm bg-amber-400" aria-hidden="true" />
            {{ $t('ui.pending_criteria_currently_in_pr_7e23', 'Pending Criteria (Currently In-Progress)') }}
          </h3>
          <ul class="space-y-4">
            <li v-for="criterion in pendingList" :key="criterion.key">
              <ProgressRow :c="criterion" titled />
            </li>
            <li v-if="prog && !pendingList.length" class="text-sm text-zinc-500">
              {{ $t('ui.everything_is_fulfilled_5b88', 'Everything is fulfilled.') }}
            </li>
          </ul>
        </div>
      </section>

      <!-- Admin Notes -->
      <section class="rounded-2xl border border-zinc-800 bg-[#111] p-6">
        <h3 class="mb-3 text-[15px] font-semibold">
          {{ $t('ui.admin_status_notes_801a', 'Admin Status Notes') }}
        </h3>
        <div class="flex gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-[13.5px] leading-relaxed text-zinc-400">
          <span class="text-lg" aria-hidden="true">ℹ️</span>
          <p>
            <span class="font-semibold text-zinc-200">
              {{ $t('ui.special_waiver_note_adbf', 'Special Waiver Note:') }}
            </span>
            {{ $t('ui.the_system_status_gauges_above_d_61e3', 'The system status gauges above depend on live feature event logs. If you do not meet the strict 70% threshold, your application can still be pushed to manual review. Platform Administrators have the authority to issue Global Rule Waivers based on original content quality and other valid considerations.we are happy to announce monitization waivers for early viorp users in Brazil(piloting for south America), Nigeria (piloting for Africa), Philippines, Indonesia, India, Singapore for( asia). Morocco, Egypt, Isreal , Jordan, UAE. for Europe: Hungary, Poland.') }}
          </p>
        </div>
      </section>

      <footer class="mt-10 text-center text-[12px] text-zinc-600">
        {{ $t('ui.viorp_creator_monetization_progr_e6f8', 'VIORP • Creator Monetization Program • v1.0') }}
      </footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, onMounted, ref } from 'vue'

definePageMeta({ layout: 'default' })
useHead({ title: 'Monetization Portal - Requirements & Terms' })

interface Criterion {
  key: string
  group: 'legal' | 'activity'
  label: string
  detail: string
  current: number
  target: number
  unit: string
  progress: number
  met: boolean
}

interface VeepMonetization {
  engaged: number
  standard: number
  target: number
  days: number
  progress: number
  thresholds: {
    standard_s: number
    engaged_s: number
  }
}

interface MonetizationProgress {
  criteria: Criterion[]
  passPct: number
  waived: boolean
}

const LEGAL = [
  {
    key: 'age',
    title: 'Age Requirement',
    text: 'You must be 18 years or older to participate.',
  },
  {
    key: 'identity',
    title: 'Identity Verification',
    text: 'All monetized channels and Page Owners must complete KYC verification or possess an official platform Verified Badge.',
  },
  {
    key: 'wallet',
    title: 'Wallet Maintenance Policy',
    text: 'To keep your qualifications in active standing, a minimum total of 10 PEW must have been added through add fund methods within a period of 2 months. Note: While this wallet rule is non-binding during our early launch window, our Admin Team manually reviews your overall wallet activity prior to approving any outbound withdrawal cash-out request.',
  },
  {
    key: 'compliance',
    title: 'Platform Compliance Guardrails',
    text: 'Accounts with active community standard violations, safety flags, or fraudulent botting signatures are automatically disqualified. The Admin Team reserves the absolute right to modify criteria, freeze transactions, or reverse previous monetization approvals based on platform safety.',
  },
] as const

const ProgressRow = defineComponent({
  name: 'ProgressRow',
  props: {
    c: { type: Object as () => Criterion, required: true },
    titled: Boolean,
  },
  setup(props) {
    return () => {
      const { c, titled } = props
      const barColor = c.met
        ? 'bg-emerald-500'
        : c.progress >= 50
          ? 'bg-amber-500'
          : 'bg-rose-500'

      let value: string
      if (c.key === 'compliance') {
        value = c.met ? 'Clear' : `${c.current} open`
      } else if (c.key === 'identity') {
        value = c.met ? 'Verified' : c.progress === 50 ? 'In review' : 'Not started'
      } else {
        value = `${c.current.toLocaleString()} / ${c.target.toLocaleString()} ${c.unit}`
      }

      return h('div', { class: 'mt-2' }, [
        titled
          ? h('div', { class: 'text-[14px] font-semibold text-zinc-200' }, c.label)
          : null,
        h('div', { class: 'mb-1 flex justify-between gap-2 text-[12.5px] text-zinc-400' }, [
          h('span', { class: 'min-w-0' }, c.detail),
          h(
            'span',
            {
              class: `shrink-0 font-semibold ${c.met ? 'text-emerald-400' : 'text-zinc-300'}`,
            },
            `${value} · ${Math.round(c.progress)}%`,
          ),
        ]),
        h('div', { class: 'h-2 overflow-hidden rounded-full bg-zinc-800' }, [
          h('div', { class: `h-full ${barColor}`, style: { width: `${c.progress}%` } }),
        ]),
      ])
    }
  },
})

const veep = ref<VeepMonetization | null>(null)
const prog = ref<MonetizationProgress | null>(null)
const progErr = ref('')

const veepCriterion = computed<Criterion | null>(() => {
  if (!veep.value) return null
  return {
    key: 'veep',
    group: 'activity',
    label: 'Veep engaged views',
    detail: `${veep.value.target.toLocaleString()} engaged views in ${veep.value.days} days.`,
    current: veep.value.engaged,
    target: veep.value.target,
    unit: 'views',
    progress: veep.value.progress,
    met: veep.value.progress >= 100,
  }
})

const allCriteria = computed<Criterion[]>(() => [
  ...(prog.value?.criteria ?? []),
  ...(veepCriterion.value ? [veepCriterion.value] : []),
])

const byKey = computed<Record<string, Criterion | undefined>>(() =>
  Object.fromEntries(allCriteria.value.map((criterion) => [criterion.key, criterion])),
)

const activity = computed(() => allCriteria.value.filter((criterion) => criterion.group === 'activity'))
const fulfilled = computed(() => activity.value.filter((criterion) => criterion.met))
const pendingList = computed(() => activity.value.filter((criterion) => !criterion.met))
const metCount = computed(() => allCriteria.value.filter((criterion) => criterion.met).length)
const overall = computed(() =>
  allCriteria.value.length ? Math.round((metCount.value / allCriteria.value.length) * 100) : 0,
)

onMounted(async () => {
  const [veepResult, progressResult] = await Promise.allSettled([
    $fetch<VeepMonetization>('/api/veep/monetization'),
    $fetch<MonetizationProgress>('/api/monetization/progress'),
  ])

  veep.value = veepResult.status === 'fulfilled' ? veepResult.value : null

  if (progressResult.status === 'fulfilled') {
    prog.value = progressResult.value
  } else {
    progErr.value = 'Sign in to see your progress.'
  }
})
</script>

```
