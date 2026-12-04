import { onMounted, onUnmounted, ref, type Ref } from 'vue'

const SESSION_KEY = 'viorp.viewed'
const sessionSeen = (): Set<string> => {
  try { return new Set(JSON.parse(sessionStorage.getItem(SESSION_KEY) || '[]') as string[]) } catch { return new Set() }
}
const markSeen = (key: string) => {
  try {
    const seen = sessionSeen()
    seen.add(key)
    sessionStorage.setItem(SESSION_KEY, JSON.stringify([...seen].slice(-2000)))
  } catch { /* storage unavailable */ }
}

/**
 * Counts a view once a post/Veep stays 60% visible for 1.5 s; each item counts once
 * per session (sessionStorage) across Web, PWA and Capacitor WebViews.
 */
export function useTrackView(
  targetRef: Ref<HTMLElement | null>,
  itemId: string,
  type: 'post' | 'veep',
  onIncrement: (id: string) => void
) {
  const key = `${type}:${itemId}`
  const hasCounted = ref(false)
  let observer: IntersectionObserver | null = null
  let timer: ReturnType<typeof setTimeout> | null = null

  onMounted(() => {
    if (!targetRef.value || typeof IntersectionObserver === 'undefined') return
    if (sessionSeen().has(key)) { hasCounted.value = true; return }

    observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry?.isIntersecting && !hasCounted.value) {
          if (timer) return
          timer = setTimeout(() => {
            timer = null
            if (hasCounted.value || sessionSeen().has(key)) return
            hasCounted.value = true
            markSeen(key)
            observer?.disconnect()
            onIncrement(itemId)
          }, 1500)
        } else if (timer) {
          clearTimeout(timer)
          timer = null
        }
      },
      { threshold: 0.6 }
    )

    observer.observe(targetRef.value)
  })

  onUnmounted(() => {
    observer?.disconnect()
    if (timer) clearTimeout(timer)
  })

  return { hasCounted }
}
