<script setup lang="ts">
import { useTrackView } from '~/composables/useTrackView'

const props = withDefaults(defineProps<{ postId: string, variant?: 'pill' | 'vertical' }>(), { variant: 'pill' })
const el = ref<HTMLElement | null>(null)
const views = useTrackView(el, props.postId, props.variant === 'vertical' ? '.veep-card' : 'article.post-card')
const uid = useId()
const format = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
</script>

<template>
  <span ref="el" class="views-badge" :class="variant" :aria-label="`${views} views`" role="img">
    <svg viewBox="0 0 24 26" aria-hidden="true">
      <defs>
        <linearGradient :id="`${uid}-gold`" x2="1" y2="1"><stop stop-color="#FDE047" /><stop offset="1" stop-color="#F59E0B" /></linearGradient>
        <linearGradient :id="`${uid}-purple`" x2="1" y2="1"><stop stop-color="#C084FC" /><stop offset="1" stop-color="#7E22CE" /></linearGradient>
        <linearGradient :id="`${uid}-cyan`" x2="1" y2="1"><stop stop-color="#F0F9FF" /><stop offset="1" stop-color="#7DD3FC" /></linearGradient>
      </defs>
      <path d="M3.5 2.5H9.2L13.5 14.5H8.2L3.5 2.5Z" :fill="`url(#${uid}-gold)`" />
      <path d="M20.5 2.5H14.8L10.5 14.5H15.8L20.5 2.5Z" :fill="`url(#${uid}-purple)`" />
      <circle cx="12" cy="19" r="4.8" :fill="`url(#${uid}-cyan)`" stroke="#0F172A" stroke-width="1.2" />
    </svg>
    <span class="views-label"><strong>{{ format.format(views).toLowerCase() }}</strong><small>Views</small></span>
  </span>
</template>

<style scoped>
.views-badge { display: inline-flex; align-items: center; gap: .3rem; border: 1px solid #ffffff26; border-radius: 999px; padding: .15rem .45rem; white-space: nowrap; line-height: 1; }
.views-badge svg { width: 18px; height: 20px; }
.views-label { display: grid; gap: 2px; font-size: .75rem; }
.views-label small { font-size: .6rem; opacity: .8; }
.vertical { flex-direction: column; border: 0; text-align: center; }
.vertical svg { width: 24px; height: 26px; }
</style>
