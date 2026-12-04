import { Capacitor } from '@capacitor/core'
import { createNativeApiFetch } from '~/utils/native-api-fetch'

export default defineNuxtPlugin({
  name: 'native-api',
  enforce: 'pre',
  dependsOn: ['supabase'],
  setup() {
    if (!Capacitor.isNativePlatform()) return
    const { apiUrl, siteUrl } = useRuntimeConfig().public
    const target = new URL(apiUrl || siteUrl)
    if (target.protocol !== 'https:') throw new Error('The native API requires an HTTPS URL')
    const supabase = useSupabaseClient()
    globalThis.fetch = createNativeApiFetch(globalThis.fetch.bind(globalThis), new URL(location.href), target,
      async () => (await supabase.auth.getSession()).data.session?.access_token)
  },
})
