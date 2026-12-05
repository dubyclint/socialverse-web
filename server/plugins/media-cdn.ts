import { toMediaCdnUrls } from '~/server/utils/media-cdn'

/** Rewrites Supabase Storage public URLs in API JSON to the edge-cached /media proxy. */
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('beforeResponse', (event, response) => {
    if (!event.path.startsWith('/api/') || !response.body || typeof response.body !== 'object') return
    if (response.body instanceof ReadableStream || Buffer.isBuffer(response.body)) return
    try {
      const json = JSON.stringify(response.body)
      const next = toMediaCdnUrls(json)
      if (next !== json) response.body = JSON.parse(next)
    } catch { /* non-JSON body */ }
  })
})
