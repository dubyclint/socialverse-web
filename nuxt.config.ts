// ============================================================================
// FILE: /nuxt.config.ts - SECURED PRODUCTION CONFIGURATION FOR NUXT 4
// ============================================================================

import { fileURLToPath } from 'node:url'

// `CAPACITOR_BUILD=true nuxi generate` produces the static SPA bundle the native
// shells load; the default build stays SSR for the web.
const isCapacitorBuild = process.env.CAPACITOR_BUILD === 'true'

export default defineNuxtConfig({
  compatibilityDate: '2024-04-03',
  devtools: { enabled: false },
  ssr: !isCapacitorBuild,

  future: {
    compatibilityVersion: 4,
  },

  alias: {
    '@social': fileURLToPath(new URL('./services/social', import.meta.url)),
    '@financial': fileURLToPath(new URL('./services/financial', import.meta.url)),
    '@gateway': fileURLToPath(new URL('./server/gateway', import.meta.url)),
  },

  modules: [
    '@nuxtjs/supabase',
    '@nuxtjs/tailwindcss',
    '@nuxtjs/color-mode',
    '@pinia/nuxt',
  ],

  components: [
    // Templates reference these as <Icon>, <Logo>, <ToggleSwitch>, ... not <UiIcon>
    { path: '~/components/ui', pathPrefix: false },
    '~/components',
  ],

  plugins: [
    { src: '~/plugins/00-init-sequence.client', mode: 'client' },
    { src: '~/plugins/socialverse-socket.client', mode: 'client' },
    { src: '~/plugins/session-timeout.client', mode: 'client' },
    { src: '~/plugins/platform.client', mode: 'client' },
  ],

  supabase: {
    url: process.env.SUPABASE_URL || process.env.NUXT_PUBLIC_SUPABASE_URL,
    key: process.env.SUPABASE_ANON_KEY || process.env.NUXT_PUBLIC_SUPABASE_ANON_KEY,
    redirect: true,
    redirectOptions: {
      login: '/signin',
      callback: '/auth/verify-email',
      exclude: [
        '/', '/register', '/feed', '/stream', '/signin', '/signup', 
        '/auth/forgot-password', '/auth/reset-password', '/terms-and-policy', '/privacy', '/terms', '/offline.html',
        '/.well-known/*',
      ],
      saveRedirectToCookie: true,
    },
    types: '~/types/database.types.ts',
    // `cookieOptions` only accepts cookie serialization options; the cookie name
    // is controlled by `cookiePrefix`. Set it explicitly so the prefix is stable
    // whether or not SUPABASE_URL is present at build time (it otherwise defaults
    // to a value derived from the URL, which would differ between build and runtime).
    cookiePrefix: 'sb-socialverse',
    // Native shells keep the session in localStorage: WebView cookies expire after 8 idle
    // hours and are lost when Android kills the app before CookieManager flushes them.
    useSsrCookies: !isCapacitorBuild,
    cookieOptions: {
      // Matches the 30-day idle sign-out; idle time only locks the wallet (server-enforced).
      maxAge: 60 * 60 * 24 * 30,
      path: '/',
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    },
  },

  routeRules: {
    '/_nuxt/**': { headers: { 'Cache-Control': 'public, max-age=31536000, immutable' } },
    '/favicon.ico': { headers: { 'Cache-Control': 'public, max-age=86400' } },
    '/manifest.json': { headers: { 'Cache-Control': 'public, max-age=3600' } },
    '/offline.html': { headers: { 'Cache-Control': 'public, max-age=3600' } },
    '/sw.js': { headers: { 'Cache-Control': 'public, max-age=3600' } },
    '/admin/**': { ssr: false },
    '/api/**': { cache: false },
    // Public, user-independent reads: cached server-side (Upstash when configured) to save Supabase round trips.
    '/api/interests': { swr: 300, headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600' } },
    '/api/translations': { swr: 600, headers: { 'Cache-Control': 'public, max-age=300, s-maxage=600, stale-while-revalidate=3600' } },
    '/api/legal/fees': { swr: 300, headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600' } },
    '/**': {
      headers: {
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'X-XSS-Protection': '1; mode=block',
      },
    },
  },

  runtimeConfig: {
    supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    jwtSecret: process.env.JWT_SECRET,
    password: process.env.PASSWORD,
    mailersendApiToken: process.env.MAILERSEND_API_TOKEN,
    cloudflareAccountId: process.env.CLOUDFLARE_ACCOUNT_ID,
    cloudflareStreamToken: process.env.CLOUDFLARE_STREAM_TOKEN,
    paystackSecretKey: process.env.PAYSTACK_SECRET_KEY,
    flutterwaveSecretKey: process.env.FLUTTERWAVE_SECRET_KEY,
    flutterwaveWebhookHash: process.env.FLUTTERWAVE_WEBHOOK_HASH,
    nowpaymentsApiKey: process.env.NOWPAYMENTS_API_KEY,
    bachsApiKey: process.env.BACHS_API_KEY,
    bachsWebhookSecret: process.env.BACHS_WEBHOOK_SECRET,
    nowpaymentsIpnSecret: process.env.NOWPAYMENTS_IPN_SECRET,
    upstashRedisRestUrl: process.env.UPSTASH_REDIS_REST_URL,
    upstashRedisRestToken: process.env.UPSTASH_REDIS_REST_TOKEN,
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN,
    telegramWebhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET,
    turnUrls: process.env.TURN_URLS,
    turnUsername: process.env.TURN_USERNAME,
    turnCredential: process.env.TURN_CREDENTIAL,
    cloudflareTurnKeyId: process.env.CLOUDFLARE_TURN_KEY_ID,
    cloudflareTurnApiToken: process.env.CLOUDFLARE_TURN_API_TOKEN,
    googleTranslateApiKey: process.env.GOOGLE_TRANSLATE_API_KEY,
    deeplApiKey: process.env.DEEPL_API_KEY,
    libretranslateUrl: process.env.LIBRETRANSLATE_URL,
    libretranslateApiKey: process.env.LIBRETRANSLATE_API_KEY,

    public: {
      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || 'https://viorp.com',
      legalBusinessAddress: process.env.NUXT_PUBLIC_LEGAL_BUSINESS_ADDRESS || '',
      dmcaAgentName: process.env.NUXT_PUBLIC_DMCA_AGENT_NAME || '',
      dmcaAgentAddress: process.env.NUXT_PUBLIC_DMCA_AGENT_ADDRESS || '',
      dmcaAgentEmail: process.env.NUXT_PUBLIC_DMCA_AGENT_EMAIL || 'copyright@viorp.com',
      // Backend origin for native (bundled) builds; empty on web where calls stay same-origin.
      apiUrl: process.env.NUXT_PUBLIC_API_URL || '',
      socketUrl: process.env.NUXT_PUBLIC_SOCKET_URL,
      supabaseUrl: process.env.NUXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL,
      supabaseKey: process.env.NUXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY,
      enablePremium: true,
      enableAnalytics: true,
      isCapacitorBuild,
      // OTA channel this bundle belongs to (development on staging builds, production on main).
      otaChannel: process.env.CAPGO_CHANNEL || 'production',
      // Android build number from which the app ships google-services.json; older builds crash on push register.
      fcmMinBuild: Number(process.env.NUXT_PUBLIC_FCM_MIN_BUILD || 0),
      telegramBotUsername: process.env.NUXT_PUBLIC_TELEGRAM_BOT_USERNAME || 'Viorp_verification_bot',
      appDomain: process.env.NUXT_PUBLIC_APP_DOMAIN || process.env.NUXT_PUBLIC_SITE_URL || 'https://viorp.com',
    },
  },

  css: [
    '~/assets/css/theme.css',
    '~/assets/css/app.css',
    '~/assets/css/main.css',
    '~/assets/css/transitions.css',
    '~/assets/css/platform.css',
    'vue-virtual-scroller/dist/vue-virtual-scroller.css'
  ],
  
  colorMode: {
    classSuffix: '',
    preference: 'dark',
    fallback: 'dark',
  },

  app: {
    baseURL: process.env.NUXT_APP_BASE_URL || '/',
    head: {
      title: 'Viorp - Connect, Share, and Grow',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' },
        { name: 'description', content: 'Next-Generation Social Commerce Network.' },
        { name: 'theme-color', content: '#0A0F1E' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/logo.svg' },
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32x32.png' },
        { rel: 'icon', type: 'image/png', sizes: '16x16', href: '/favicon-16x16.png' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/manifest.json' },
      ],
      script: [{ src: '/register-sw.js', async: true, defer: true }],
    },
    pageTransition: false,
    layoutTransition: false,
  },

  vite: {
    optimizeDeps: {
      include: ['@nuxtjs/supabase', 'vue', 'pinia'],
    },
    build: {
      minify: 'esbuild',
      sourcemap: 'hidden',
      commonjsOptions: { transformMixedEsModules: true },
    },
  },

  experimental: {
    payloadExtraction: true,
    renderJsonPayloads: true,
    asyncEntry: true,
  },

  typescript: {
    strict: true,
    shim: false,
    tsConfig: {
      compilerOptions: {
        paths: {
          '@social/*': ['./services/social/*'],
          '@financial/*': ['./services/financial/*'],
          '@gateway/*': ['./server/gateway/*'],
        },
      },
    },
  },

  nitro: {
    // Dot-directories under server/routes are not scanned, so the App Links file is registered explicitly.
    handlers: [{ route: '/.well-known/assetlinks.json', method: 'get', handler: '~/server/handlers/assetlinks.ts' }],
    preset: isCapacitorBuild ? 'static' : (process.env.NITRO_PRESET || 'node-server'),
    minify: true,
    sourceMap: false,
    // Pre-compressed twins (.gz/.br) collide in the Android asset packager, which
    // strips those extensions, so native bundles ship the plain files only.
    compressPublicAssets: !isCapacitorBuild,
    // Required for the Socket.IO bridge in server/gateway/socket/plugin.ts.
    experimental: {
      websocket: true,
      openAPI: true,
    },
    // Generated from the server/api routes. Served in production, but server/middleware/api-docs.ts requires API_DOCS_KEY there.
    openAPI: {
      meta: { title: 'Viorp API', version: '1.0.0' },
      production: 'runtime',
      route: '/_openapi.json',
      ui: { scalar: { route: '/_docs' }, swagger: false },
    },
    plugins: isCapacitorBuild ? [] : ['~/server/gateway/socket/plugin.ts'],
    prerender: isCapacitorBuild
      // SPA shell only: Capacitor needs index.html as the single entry point.
      ? { crawlLinks: false, routes: ['/'], failOnError: false }
      : {
          crawlLinks: true,
          routes: ['/sitemap.xml', '/robots.txt', '/offline.html'],
          ignore: ['/admin'],
        },
  },
})
