export interface AppLocale {
  code: string
  english: string
  native: string
  rtl?: boolean
}

export const APP_LOCALES: readonly AppLocale[] = [
  { code: 'en', english: 'English', native: 'English' },
  { code: 'pt', english: 'Portuguese', native: 'Português' },
  { code: 'fr', english: 'French', native: 'Français' },
  { code: 'es', english: 'Spanish', native: 'Español' },
  { code: 'de', english: 'German', native: 'Deutsch' },
  { code: 'it', english: 'Italian', native: 'Italiano' },
  { code: 'nl', english: 'Dutch', native: 'Nederlands' },
  { code: 'ru', english: 'Russian', native: 'Русский' },
  { code: 'tr', english: 'Turkish', native: 'Türkçe' },
  { code: 'pl', english: 'Polish', native: 'Polski' },
  { code: 'yo', english: 'Yoruba', native: 'Yorùbá' },
  { code: 'ig', english: 'Igbo', native: 'Igbo' },
  { code: 'ha', english: 'Hausa', native: 'Hausa' },
  { code: 'sw', english: 'Swahili', native: 'Kiswahili' },
  { code: 'am', english: 'Amharic', native: 'አማርኛ' },
  { code: 'zu', english: 'Zulu', native: 'isiZulu' },
  { code: 'ar', english: 'Arabic', native: 'العربية', rtl: true },
  { code: 'ur', english: 'Urdu', native: 'اردو', rtl: true },
  { code: 'fa', english: 'Persian', native: 'فارسی', rtl: true },
  { code: 'he', english: 'Hebrew', native: 'עברית', rtl: true },
  { code: 'hi', english: 'Hindi', native: 'हिन्दी' },
  { code: 'bn', english: 'Bengali', native: 'বাংলা' },
  { code: 'zh-CN', english: 'Chinese (Simplified)', native: '简体中文' },
  { code: 'ja', english: 'Japanese', native: '日本語' },
  { code: 'ko', english: 'Korean', native: '한국어' },
  { code: 'id', english: 'Indonesian', native: 'Bahasa Indonesia' },
  { code: 'ms', english: 'Malay', native: 'Bahasa Melayu' },
  { code: 'vi', english: 'Vietnamese', native: 'Tiếng Việt' },
  { code: 'th', english: 'Thai', native: 'ไทย' }
]

const BY_CODE = new Map(APP_LOCALES.map(l => [l.code.toLowerCase(), l.code]))
const ALIASES: Record<string, string> = { zh: 'zh-CN', iw: 'he', in: 'id', tl: 'en' }

/** Maps a browser/device tag (e.g. "pt-BR", "zh-Hans-CN", "zh") to a supported app locale, else English. */
export function resolveLocale(tag?: string | null): string {
  const t = String(tag ?? '').trim().toLowerCase().replace('_', '-')
  if (!t) return 'en'
  if (BY_CODE.has(t)) return BY_CODE.get(t)!
  const base = t.split('-')[0]!
  return ALIASES[base] ?? BY_CODE.get(base) ?? 'en'
}

export const isRtlLocale = (code: string) => APP_LOCALES.some(l => l.code === code && l.rtl)

const COUNTRY_GROUPS: Record<string, string> = {
  fr: 'FR LU MC SN CI CM ML BF NE TG BJ GN CD CG GA MG HT TD CF DJ KM BI',
  es: 'ES MX AR CO CL PE VE EC GT CU BO DO HN PY SV NI CR PA UY GQ PR',
  pt: 'BR PT AO MZ CV GW ST TL',
  de: 'DE AT LI',
  it: 'IT SM VA',
  nl: 'NL SR',
  ru: 'RU BY KG',
  tr: 'TR',
  pl: 'PL',
  ar: 'SA AE EG IQ JO KW LB LY MA DZ TN OM QA BH YE SY SD MR PS',
  ur: 'PK',
  fa: 'IR AF',
  he: 'IL',
  bn: 'BD',
  'zh-CN': 'CN TW HK MO SG',
  ja: 'JP',
  ko: 'KR',
  id: 'ID',
  ms: 'MY BN',
  vi: 'VN',
  th: 'TH',
  am: 'ET',
  sw: 'TZ'
}
const BY_COUNTRY = new Map(Object.entries(COUNTRY_GROUPS).flatMap(([code, list]) => list.split(' ').map(c => [c, code] as const)))

/** Main app language for a country (ISO 3166 alpha-2); English where English is official or the country is mixed. */
export const localeForCountry = (country?: string | null): string => BY_COUNTRY.get(String(country ?? '').toUpperCase()) ?? 'en'
