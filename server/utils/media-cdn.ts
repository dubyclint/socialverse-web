// Public Supabase Storage media is served through `${MEDIA_CDN_BASE}/<bucket>/<path>`
// (default https://viorp.com/media), which Cloudflare caches at the edge, so
// Supabase only serves each object once per edge location instead of per view.
export const PUBLIC_MEDIA_BUCKETS = new Set(['posts', 'uploads', 'avatars', 'chat-media', 'streams', 'gifts', 'ads'])

export const supabaseStorageBase = () => {
  const url = (process.env.SUPABASE_URL || process.env.NUXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '')
  return url ? `${url}/storage/v1/object/public/` : ''
}

export const mediaCdnBase = () => {
  const base = process.env.MEDIA_CDN_BASE ?? 'https://viorp.com/media'
  return base === 'off' ? '' : base.replace(/\/+$/, '') + '/'
}

export const toMediaCdnUrls = (json: string): string => {
  const from = supabaseStorageBase()
  const to = mediaCdnBase()
  return from && to && json.includes(from) ? json.split(from).join(to) : json
}
