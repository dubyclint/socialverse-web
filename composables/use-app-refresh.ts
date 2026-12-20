/** Gesture-heavy or live screens, and screens holding unsaved input (composers, forms, payments), are never remounted. */
const NO_REFRESH = /^\/(veep|chat|messages|live|stream|call|admin|control|posts|p2p|add-funds|escrow|verification|support-chat|pewgift|match-filters|signin|signup|auth)(\/|$)|\/(edit|create|new|manage|broadcast)(\/|$)/

export const canSoftRefresh = (path: string) => !NO_REFRESH.test(path)

/**
 * Soft refresh like Facebook's pull-down: renews the Supabase session if needed, re-runs Nuxt data
 * and remounts the current page (so its onMounted loaders run again). Never signs the user out.
 */
export const useAppRefresh = () => {
  const pageKey = useState('app:page-refresh-key', () => 0)
  const refreshing = useState('app:refreshing', () => false)

  const refresh = async () => {
    if (refreshing.value) return
    refreshing.value = true
    try {
      const supabase = useSupabaseClient()
      // getSession() refreshes an expired access token with the stored refresh token; errors are ignored
      // so a flaky network never logs anyone out.
      await supabase.auth.getSession().catch(() => undefined)
      window.dispatchEvent(new CustomEvent('viorp:refresh'))
      await refreshNuxtData().catch(() => undefined)
      pageKey.value++
    } finally {
      setTimeout(() => { refreshing.value = false }, 400)
    }
  }

  return { pageKey, refreshing, refresh }
}
