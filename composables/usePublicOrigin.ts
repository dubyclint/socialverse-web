import { Capacitor } from '@capacitor/core'

/** Origin for links shared outside the app: native shells run on localhost, so they use the public site URL. */
export const usePublicOrigin = () => {
  const site = String(useRuntimeConfig().public.siteUrl || '').replace(/\/$/, '')
  return () => (Capacitor.isNativePlatform() && site ? site : window.location.origin)
}
