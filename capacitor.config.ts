import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: process.env.CAPACITOR_APP_ID || 'com.viorp.app',
  appName: 'Viorp',
  webDir: '.output/public',
  android: {
    allowMixedContent: false
  },
  ios: {
    contentInset: 'always'
  },
  server: {
    // Zero-URL native architecture: the shell always serves the bundled SPA from
    // webDir (.output/public, built by `npm run build:mobile`). It never loads a
    // live site; API/socket calls go to NUXT_PUBLIC_API_URL / siteUrl over CORS
    // (origins capacitor://localhost and https://localhost are allowlisted).
    // Web-only fixes reach installed apps through OTA bundles (see DEPLOYMENT.md).
    androidScheme: 'https',
    hostname: 'localhost',
    // Developer live reload only: CAPACITOR_LIVE_RELOAD=1 CAPACITOR_SERVER_URL=http://<lan-ip>:3000
    ...(process.env.CAPACITOR_LIVE_RELOAD === '1' && process.env.CAPACITOR_SERVER_URL
      ? { url: process.env.CAPACITOR_SERVER_URL, cleartext: process.env.CAPACITOR_SERVER_URL.startsWith('http:') }
      : {})
  },
  plugins: {
    // Screenshots are only blocked while a View Once photo/video is open (components/chat/view-once-viewer.vue).
    PrivacyScreen: {
      enable: false
    },
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#0A0F1E',
      showSpinner: false
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0A0F1E'
    },
    // OTA web bundles (see DEPLOYMENT.md); native code still ships via the store.
    // Store builds from `staging` listen on the development channel, `main` builds on production.
    // autoUpdate is off: plugins/ota-updater.client.ts tries Capgo Cloud first and falls back to
    // the self-hosted /api/ota/manifest when Capgo is unavailable (trial ended, quota, outage).
    CapacitorUpdater: {
      autoUpdate: false,
      statsUrl: '',
      ...(process.env.CAPGO_CHANNEL ? { defaultChannel: process.env.CAPGO_CHANNEL } : {})
    }
  }
}

export default config
