import { Capacitor } from '@capacitor/core'
import { canSoftRefresh, useAppRefresh } from '~/composables/use-app-refresh'

/** Coming back after a long time away refreshes the screen instead of showing stale data. */
const STALE_AFTER_MS = 10 * 60_000

export default defineNuxtPlugin(() => {
  const { refresh } = useAppRefresh()
  let hiddenAt = 0

  const onHide = () => { hiddenAt = Date.now() }
  const onShow = () => {
    const away = hiddenAt ? Date.now() - hiddenAt : 0
    hiddenAt = 0
    const supabase = useSupabaseClient()
    // Native WebViews pause timers in the background; restart Supabase's token auto-refresh on return.
    void supabase.auth.startAutoRefresh().catch(() => undefined)
    if (away >= STALE_AFTER_MS && canSoftRefresh(useRouter().currentRoute.value.path)) void refresh()
  }

  document.addEventListener('visibilitychange', () => (document.hidden ? onHide() : onShow()))
  if (Capacitor.isNativePlatform()) {
    void import('@capacitor/app').then(({ App }) => {
      App.addListener('appStateChange', ({ isActive }) => (isActive ? onShow() : onHide()))
    }).catch(() => undefined)
  }
})
