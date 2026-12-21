/** Full-screen gesture/live screens: pulling down there is part of their own UI. */
const NO_PULL = /^\/(veep|live|stream|call)(\/|$)/
/** Forms, payments and admin tools: data is reloaded in place, the page itself is never remounted. */
const KEEP_MOUNTED = /^\/(posts\/create|posts\/[^/]+\/edit|p2p\/sell|add-funds|escrow|verification|support-chat|pewgift|match-filters|signin|signup|auth|ads\/create|profile\/edit|profile\/complete|admin|control|manager)(\/|$)/

export const canSoftRefresh = (path: string) => !NO_PULL.test(path)

const SKIP_INPUT_TYPES = new Set(['hidden', 'checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'search'])

/** True when the user has typed or picked something that a remount would throw away. */
const hasUnsavedInput = () => {
  if (document.querySelector('[data-keep-mounted]')) return true
  for (const el of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')) {
    if (el.readOnly || el.disabled || (el instanceof HTMLInputElement && SKIP_INPUT_TYPES.has(el.type))) continue
    if (el instanceof HTMLInputElement && el.type === 'file' ? !!el.files?.length : el.value.trim() !== '') return true
  }
  return [...document.querySelectorAll<HTMLElement>('[contenteditable="true"]')].some(el => !!el.textContent?.trim())
}

const withTimeout = (p: Promise<unknown>, ms = 8000) =>
  Promise.race([p.catch(() => undefined), new Promise(resolve => setTimeout(resolve, ms))])

/**
 * Soft refresh like Facebook's pull-down: renews the Supabase session if needed, tells listening screens
 * to reload (`viorp:refresh`), re-runs Nuxt data and, when nothing unsaved is on screen, remounts the page
 * so its onMounted loaders run again. Never signs the user out.
 */
export const useAppRefresh = () => {
  const pageKey = useState('app:page-refresh-key', () => 0)
  const refreshing = useState('app:refreshing', () => false)

  const refresh = async () => {
    if (refreshing.value) return
    refreshing.value = true
    try {
      const path = useRouter().currentRoute.value.path
      const remount = !KEEP_MOUNTED.test(path) && !hasUnsavedInput()
      const supabase = useSupabaseClient()
      // getSession() refreshes an expired access token with the stored refresh token; errors are ignored
      // so a flaky network never logs anyone out.
      // Each step is capped so a slow server or a held auth lock can never leave the pull gesture stuck.
      await withTimeout(supabase.auth.getSession())
      window.dispatchEvent(new CustomEvent('viorp:refresh', { detail: { remount } }))
      if (remount) pageKey.value++
      await withTimeout(refreshNuxtData())
    } finally {
      setTimeout(() => { refreshing.value = false }, 400)
    }
  }

  return { pageKey, refreshing, refresh }
}
