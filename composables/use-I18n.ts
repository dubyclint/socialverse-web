import { ref } from 'vue'
import en from '~/locales/en.json'
import { isRtlLocale, localeForCountry, resolveLocale } from '~/shared/locales'

type Tree = { [k: string]: string | Tree }

const STORAGE_KEY = 'viorp.lang'
// One lazily loaded chunk per language; English is bundled as the fallback.
const loaders = import.meta.glob<{ default: Tree }>('../locales/*.json')

const flatten = (tree: Tree, prefix = '', out: Record<string, string> = {}) => {
  for (const [k, v] of Object.entries(tree)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (typeof v === 'string') out[key] = v
    else flatten(v, key, out)
  }
  return out
}

const FALLBACK = flatten(en as Tree)

export const currentLang = ref('en')
export const translations = ref<Record<string, string>>({})

const interpolate = (text: string, vars?: Record<string, string | number>) =>
  vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text

/** UI strings only: user-generated content is never passed through here. */
export function t(key: string, fallback?: string, vars?: Record<string, string | number>): string {
  return interpolate(translations.value[key] ?? FALLBACK[key] ?? fallback ?? key, vars)
}

function applyDocument(code: string) {
  if (typeof document === 'undefined') return
  document.documentElement.lang = code
  document.documentElement.dir = isRtlLocale(code) ? 'rtl' : 'ltr'
}

async function fetchOverrides(code: string): Promise<Record<string, string>> {
  try {
    const rows = await $fetch<Array<{ key: string, value: string }>>('/api/translations', { query: { lang: code } })
    return Object.fromEntries((Array.isArray(rows) ? rows : []).filter(r => r.key && r.value).map(r => [r.key, r.value]))
  } catch {
    return {}
  }
}

let loadSeq = 0
/** `remember` is false for the automatic startup language, so a later device-language change still applies. */
export async function setLanguage(tag: string, remember = true) {
  const code = resolveLocale(tag)
  const seq = ++loadSeq
  applyDocument(code)
  if (remember) {
    try { localStorage.setItem(STORAGE_KEY, code) } catch { /* private mode */ }
  }
  let strings: Record<string, string> = {}
  if (code !== 'en') {
    const loader = loaders[`../locales/${code}.json`]
    if (loader) strings = flatten((await loader()).default)
  }
  const overrides = await fetchOverrides(code)
  if (seq !== loadSeq) return
  translations.value = { ...strings, ...overrides }
  currentLang.value = code
}

export const getCurrentLang = () => currentLang.value

const savedLanguage = (): string | null => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved ? resolveLocale(saved) : null
  } catch { return null }
}

/** Saved choice first, then the browser/device language (Capacitor WebViews report the phone's language). */
export function detectBrowserLanguage(): string {
  const saved = savedLanguage()
  if (saved) return saved
  if (typeof navigator === 'undefined') return 'en'
  for (const tag of navigator.languages ?? [navigator.language]) {
    const code = resolveLocale(tag)
    if (code !== 'en' || tag.toLowerCase().startsWith('en')) return code
  }
  return 'en'
}

/**
 * Startup language: the user's own choice, else the device language when the app has it, else the main
 * language of the country the visitor is in (from Cloudflare's edge), else English.
 */
export async function detectStartupLanguage(): Promise<string> {
  const fromDevice = detectBrowserLanguage()
  if (fromDevice !== 'en' || savedLanguage()) return fromDevice
  try {
    const { country } = await $fetch<{ country: string | null }>('/api/app/geo', { timeout: 2500, retry: 0 })
    return localeForCountry(country)
  } catch {
    return 'en'
  }
}
