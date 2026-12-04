import type { CapacitorConfig } from '@capacitor/cli'

const updatePublicKey = process.env.CAPGO_PUBLIC_KEY?.trim()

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
    androidScheme: 'http',
    iosScheme: 'capacitor',
    hostname: 'localhost',
  },
  plugins: {
    CapacitorUpdater: {
      autoUpdate: updatePublicKey ? 'onlyDownload' : false,
      defaultChannel: process.env.CAPGO_CHANNEL || 'production',
      publicKey: updatePublicKey,
      autoDeleteFailed: true,
      resetWhenUpdate: true,
    },
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#0A0F1E',
      showSpinner: false
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0A0F1E'
    }
  }
}

export default config
