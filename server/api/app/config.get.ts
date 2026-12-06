import { setHeader } from 'h3'
import { getMobileAppConfig } from '~/server/utils/mobile-app-config'

/** Public remote config read by every client on launch (store-update prompt, maintenance, feature flags). */
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'public, max-age=60, s-maxage=60')
  return await getMobileAppConfig()
})
