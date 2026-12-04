const PRODUCTION_ORIGIN = 'https://viorp.com'

export function allowedCorsOrigins(): string[] {
  const origins = ['capacitor://localhost', 'http://localhost', PRODUCTION_ORIGIN]
  const siteUrl = process.env.NUXT_PUBLIC_SITE_URL
  if (siteUrl) {
    try {
      const url = new URL(siteUrl)
      if (url.protocol === 'https:' || url.protocol === 'http:') origins.push(url.origin)
    } catch {
      // An invalid deployment URL must not broaden the allowlist.
    }
  }
  if (process.env.NODE_ENV !== 'production') origins.push('http://localhost:3000')
  return [...new Set(origins)]
}
