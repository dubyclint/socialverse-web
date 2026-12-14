import { defineNuxtPlugin } from '#app'
import { detectBrowserLanguage, getCurrentLang, setLanguage, t } from '~/composables/use-I18n'

export default defineNuxtPlugin({
  name: 'socialverse-translation',
  setup() {
    // Server renders English; the client switches after hydration so markup matches.
    if (import.meta.client) {
      // Always load, English included, so admin overrides apply on startup; only the picker saves a choice.
      void setLanguage(detectBrowserLanguage(), false)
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
