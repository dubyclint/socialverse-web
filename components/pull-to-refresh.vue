<template>
  <div
    class="ptr-indicator"
    :style="{ transform: `translate(-50%, ${Math.min(pull, MAX) - 48}px)`, opacity: pull > 8 || refreshing ? 1 : 0 }"
    aria-hidden="true"
  >
    <span class="ptr-spinner" :class="{ spin: refreshing }" :style="{ transform: `rotate(${pull * 3}deg)` }" />
  </div>
</template>

<script setup lang="ts">
import { useAppRefresh } from '~/composables/use-app-refresh'

const THRESHOLD = 70
const MAX = 110
/** Screens with their own vertical gestures (video swipe, chat history, live, calls) keep them. */
const SKIP = /^\/(veep|chat|messages|live|stream|call|admin|control)(\/|$)/

const route = useRoute()
const { refreshing, refresh } = useAppRefresh()
const pull = ref(0)
let startY = 0
let tracking = false

/** True when the touch starts inside something that is itself scrolled down (a list, a modal…). */
const insideScrolled = (el: EventTarget | null) => {
  for (let node = el as HTMLElement | null; node && node !== document.body; node = node.parentElement) {
    if (node.dataset?.noPtr !== undefined) return true
    if (node.scrollTop > 0) return true
    const style = getComputedStyle(node)
    if (style.position === 'fixed' && node.scrollHeight > node.clientHeight) return true
  }
  return false
}

const onStart = (e: TouchEvent) => {
  tracking = false
  if (refreshing.value || e.touches.length !== 1 || SKIP.test(route.path)) return
  if ((document.scrollingElement?.scrollTop ?? window.scrollY) > 0 || insideScrolled(e.target)) return
  startY = e.touches[0]!.clientY
  tracking = true
}
const onMove = (e: TouchEvent) => {
  if (!tracking) return
  const dy = e.touches[0]!.clientY - startY
  if (dy <= 0) { pull.value = 0; return }
  pull.value = dy * 0.5
}
const onEnd = () => {
  if (!tracking) return
  tracking = false
  const go = pull.value >= THRESHOLD
  pull.value = 0
  if (go) void refresh()
}

onMounted(() => {
  window.addEventListener('touchstart', onStart, { passive: true })
  window.addEventListener('touchmove', onMove, { passive: true })
  window.addEventListener('touchend', onEnd, { passive: true })
  window.addEventListener('touchcancel', onEnd, { passive: true })
})
onBeforeUnmount(() => {
  window.removeEventListener('touchstart', onStart)
  window.removeEventListener('touchmove', onMove)
  window.removeEventListener('touchend', onEnd)
  window.removeEventListener('touchcancel', onEnd)
})
</script>

<style scoped>
.ptr-indicator { position: fixed; top: calc(env(safe-area-inset-top) + 8px); left: 50%; z-index: 9000; width: 38px; height: 38px; border-radius: 50%; background: #fff; box-shadow: 0 2px 10px rgba(0,0,0,.2); display: flex; align-items: center; justify-content: center; pointer-events: none; transition: opacity .15s; }
.ptr-spinner { width: 20px; height: 20px; border-radius: 50%; border: 3px solid #0ea5e9; border-top-color: transparent; }
.ptr-spinner.spin { animation: ptr-rot .8s linear infinite; }
@keyframes ptr-rot { to { transform: rotate(360deg); } }
</style>
