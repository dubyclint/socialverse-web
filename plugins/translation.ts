import { defineNuxtPlugin } from '#app'
import { detectBrowserLanguage, detectStartupLanguage, getCurrentLang, setLanguage, t } from '~/composables/use-I18n'

export default defineNuxtPlugin({
  name: 'socialverse-translation',
  setup() {
    // Server renders English; the client switches after hydration so markup matches.
    if (import.meta.client) {
      // Always load, English included, so admin overrides apply on startup; only the picker saves a choice.
      const first = detectBrowserLanguage()
      void setLanguage(first, false)
      // Device language unavailable or English: fall back to the visitor's country (e.g. France → French).
      void detectStartupLanguage().then((code) => { if (code !== first && getCurrentLang() === first) void setLanguage(code, false) })
    }
    return {
      provide: {
        t: (key: string, fallback?: string, vars?: Record<string, string | number>) => t(key, fallback, vars),
        setLanguage,
        getCurrentLang
      }
    }
  }
})
