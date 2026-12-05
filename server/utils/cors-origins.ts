/**
 * Origins allowed to call the API cross-origin: the web domain(s), Capacitor native
 * shells (capacitor://localhost on iOS, http(s)://localhost on Android) and local dev.
 * Extra origins: comma-separated CORS_ALLOWED_ORIGINS.
 */
const STATIC_ORIGINS = ['capacitor://localhost', 'ionic://localhost', 'http://localhost', 'https://localhost', 'http://localhost:3000']

export const allowedOrigins = (): string[] => {
  const fromEnv = [process.env.NUXT_PUBLIC_SITE_URL, process.env.NUXT_PUBLIC_APP_DOMAIN, process.env.STAGING_SITE_URL, ...(process.env.CORS_ALLOWED_ORIGINS || '').split(',')]
    .map(s => (s || '').trim().replace(/\/$/, '')).filter(Boolean)
  return [...new Set(['https://viorp.com', 'https://www.viorp.com', ...STATIC_ORIGINS, ...fromEnv])]
}

export const isAllowedOrigin = (origin: string | undefined | null): boolean =>
  !!origin && allowedOrigins().includes(origin.replace(/\/$/, ''))
