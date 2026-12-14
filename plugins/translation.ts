import { defineNuxtPlugin } from '#app'
import { detectBrowserLanguage, getCurrentLang, setLanguage, t } from '~/composables/use-I18n'

export default defineNuxtPlugin({
  name: 'socialverse-translation',
  setup() {
    // Server renders English; the client switches after hydration so markup matches.
    if (import.meta.client) {
      const lang = detectBrowserLanguage()
      if (lang !== 'en') void setLanguage(lang)
      else document.documentElement.dir = 'ltr'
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
