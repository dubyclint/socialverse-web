import { computed, onMounted, onUnmounted, reactive, type Ref } from 'vue'

const counts = reactive<Record<string, number>>({})
const pending = new Map<string, Promise<unknown>>()
const loaded = new Set<string>()
const queued = new Set<string>()
let batch: ReturnType<typeof setTimeout> | undefined
let sessionId: string | undefined

export const viewSessionId = () => {
  if (sessionId) return sessionId
  try {
    const saved = sessionStorage.getItem('viorp:view-session')
    if (saved) return (sessionId = saved)
  } catch { /* storage unavailable */ }
  sessionId = crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g,
    digit => (Number(digit) ^ (crypto.getRandomValues(new Uint8Array(1))[0]! & (15 >> (Number(digit) / 4)))).toString(16))
  try { sessionStorage.setItem('viorp:view-session', sessionId) } catch { /* storage unavailable */ }
  return sessionId
}

export const pendingView = (id: string) => pending.get(id)

function loadCount(id: string) {
  if (loaded.has(id)) return
  queued.add(id)
  batch ??= setTimeout(async () => {
    batch = undefined
    const ids = [...queued]
    queued.clear()
    for (let i = 0; i < ids.length; i += 60) {
      try {
        const response = await $fetch<{ views: Record<string, { views: number }> }>('/api/veep/views', {
          query: { ids: ids.slice(i, i + 60).join(',') },
        })
        for (const [postId, value] of Object.entries(response.views)) {
          if (!loaded.has(postId)) counts[postId] = value.views
          loaded.add(postId)
        }
      } catch { /* The next mount can retry. */ }
    }
  }, 40)
}

export function useTrackView(badge: Ref<HTMLElement | null>, id: string, selector: string) {
  let observer: IntersectionObserver | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let visible = false
  const stop = () => { clearTimeout(timer); timer = undefined }
  const visibilityChanged = () => {
    if (!visible || document.hidden) { stop(); return }
    timer ??= setTimeout(() => {
      stop()
      if (document.hidden || !visible) return
      const session = viewSessionId()
      const key = `viorp:view:${session}:${id}`
      try { if (sessionStorage.getItem(key)) { observer?.disconnect(); return } } catch { /* storage unavailable */ }
      if (pending.has(id)) return
      const request = $fetch<{ views: number }>(`/api/posts/${id}/view`, {
        method: 'POST', body: { sessionId: session },
      }).then((response) => {
        counts[id] = response.views
        loaded.add(id)
        try { sessionStorage.setItem(key, '1') } catch { /* storage unavailable */ }
        observer?.disconnect()
      }).catch(() => {}).finally(() => pending.delete(id))
      pending.set(id, request)
    }, 1500)
  }

  onMounted(() => {
    loadCount(id)
    const target = badge.value?.closest(selector)
    if (!target || typeof IntersectionObserver === 'undefined') return
    observer = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting && entry.intersectionRatio >= 0.6
      visibilityChanged()
    }, { threshold: 0.6 })
    observer.observe(target)
    document.addEventListener('visibilitychange', visibilityChanged)
  })
  onUnmounted(() => {
    stop()
    observer?.disconnect()
    document.removeEventListener('visibilitychange', visibilityChanged)
  })
  return computed(() => counts[id] ?? 0)
}
