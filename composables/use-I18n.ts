import { ref } from 'vue'
import en from '~/locales/en.json'
import { isRtlLocale, resolveLocale } from '~/shared/locales'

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

/** Saved choice first, then the browser/device language (Capacitor WebViews report the phone's language). */
export function detectBrowserLanguage(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) return resolveLocale(saved)
  } catch { /* ignore */ }
  if (typeof navigator === 'undefined') return 'en'
  for (const tag of navigator.languages ?? [navigator.language]) {
    const code = resolveLocale(tag)
    if (code !== 'en' || tag.toLowerCase().startsWith('en')) return code
  }
  return 'en'
}
