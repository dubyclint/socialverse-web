<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  views: number
  variant?: 'pill' | 'vertical' // 'pill' for Posts Feed, 'vertical' for Veep overlay
}

const props = withDefaults(defineProps<Props>(), {
  views: 0,
  variant: 'pill',
})

const emit = defineEmits<{
  (e: 'click'): void
}>()

// Formats 2000 -> "2k", 1450 -> "1.4k", 1200000 -> "1.2m"
const formattedViews = computed(() => {
  const count = props.views
  if (!count || count < 0) return '0'
  if (count < 1000) return count.toString()

  return Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  })
    .format(count)
    .toLowerCase()
})

// Unique gradient IDs so multiple badges on the same feed don't collide
const uid = Math.random().toString(36).substring(2, 9)
</script>

<template>
  <!-- Vertical Variant (Optional for Veep right-hand action bar) -->
  <button
    v-if="variant === 'vertical'"
    type="button"
    @click="emit('click')"
    class="flex flex-col items-center gap-1 select-none active:scale-95 transition-transform"
  >
    <div
      class="p-2 rounded-full bg-black/45 backdrop-blur-md border border-white/15 shadow-[0_0_15px_rgba(255,255,255,0.16)]"
    >
      <svg class="w-6 h-6" viewBox="0 0 24 26" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M3.5 2.5H9.2L13.5 14.5H8.2L3.5 2.5Z" :fill="`url(#left-${uid})`" />
        <path d="M20.5 2.5H14.8L10.5 14.5H15.8L20.5 2.5Z" :fill="`url(#right-${uid})`" />
        <circle
          cx="12"
          cy="19"
          r="4.8"
          :fill="`url(#disc-${uid})`"
          stroke="#0F172A"
          stroke-width="1.2"
        />
        <defs>
          <linearGradient :id="`left-${uid}`" x1="3.5" y1="2.5" x2="12" y2="14.5" gradientUnits="userSpaceOnUse">
            <stop stop-color="#FDE047" />
            <stop offset="1" stop-color="#F59E0B" />
          </linearGradient>
          <linearGradient :id="`right-${uid}`" x1="20.5" y1="2.5" x2="12" y2="14.5" gradientUnits="userSpaceOnUse">
            <stop stop-color="#C084FC" />
            <stop offset="1" stop-color="#7E22CE" />
          </linearGradient>
          <linearGradient :id="`disc-${uid}`" x1="8" y1="14" x2="16" y2="24" gradientUnits="userSpaceOnUse">
            <stop stop-color="#F0F9FF" />
            <stop offset="1" stop-color="#7DD3FC" />
          </linearGradient>
        </defs>
      </svg>
    </div>
    <span class="text-xs font-bold text-white drop-shadow leading-none">{{ formattedViews }}</span>
    <span class="text-[10px] text-gray-300 leading-none">Views</span>
  </button>

  <!-- Horizontal Glowing Pill Variant (Exact match to your screenshot) -->
  <button
    v-else
    type="button"
    @click="emit('click')"
    class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.08] border border-white/15 shadow-[0_0_16px_rgba(255,255,255,0.14)] active:scale-95 hover:bg-white/[0.14] transition-all select-none"
  >
    <svg
      class="w-[18px] h-[20px] shrink-0"
      viewBox="0 0 24 26"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <!-- Left Gold Ribbon -->
      <path d="M3.5 2.5H9.2L13.5 14.5H8.2L3.5 2.5Z" :fill="`url(#left-${uid})`" />
      <!-- Right Purple Ribbon -->
      <path d="M20.5 2.5H14.8L10.5 14.5H15.8L20.5 2.5Z" :fill="`url(#right-${uid})`" />
      <!-- Bottom Cyan Medal Circle -->
      <circle
        cx="12"
        cy="19"
        r="4.8"
        :fill="`url(#disc-${uid})`"
        stroke="#0F172A"
        stroke-width="1.2"
      />
      <defs>
        <linearGradient :id="`left-${uid}`" x1="3.5" y1="2.5" x2="12" y2="14.5" gradientUnits="userSpaceOnUse">
          <stop stop-color="#FDE047" />
          <stop offset="1" stop-color="#F59E0B" />
        </linearGradient>
        <linearGradient :id="`right-${uid}`" x1="20.5" y1="2.5" x2="12" y2="14.5" gradientUnits="userSpaceOnUse">
          <stop stop-color="#C084FC" />
          <stop offset="1" stop-color="#7E22CE" />
        </linearGradient>
        <linearGradient :id="`disc-${uid}`" x1="8" y1="14" x2="16" y2="24" gradientUnits="userSpaceOnUse">
          <stop stop-color="#F0F9FF" />
          <stop offset="1" stop-color="#7DD3FC" />
        </linearGradient>
      </defs>
    </svg>

    <div class="flex flex-col items-start leading-none text-left">
      <span class="text-[13px] font-bold text-white tracking-tight">
        {{ formattedViews }}
      </span>
      <span class="text-[9px] font-medium text-gray-400 mt-0.5">
        Views
      </span>
    </div>
  </button>
</template>
