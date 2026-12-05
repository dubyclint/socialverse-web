import { getServiceClient } from '~/server/utils/supabase-admin'
import { CORE_LANGUAGES, isLanguageCode } from '~/shared/languages'

export interface ViewerLanguages {
  primary: string
  custom: string[]
  /** Languages added in the last 24h — the hard-priority override window. */
  overrides: string[]
  country: string | null
  /** primary + custom + overrides, deduped; the language-first rendering set. */
  all: string[]
}

export const CORE_CODES = new Set(CORE_LANGUAGES.map(l => l.code))

/**
 * Viewer language profile for ranking. Cold start: a profile without country/locale is
 * anchored once from IP geo, device locale (Accept-Language) and the phone/SIM country.
 */
export const loadViewerLanguages = async (
  userId: string,
  locale: { language: string | null, country: string | null }
): Promise<ViewerLanguages> => {
  const db = getServiceClient()
  const [{ data: me }, { data: ov }] = await Promise.all([
    db.from('user').select('primary_language, custom_languages, country_code, device_locale, phone_country' as never).eq('user_id', userId).maybeSingle(),
    db.from('user_language_overrides' as never).select('language_code').eq('user_id', userId).gt('expires_at', new Date().toISOString())
  ])
  const row = me as unknown as { primary_language?: string | null, custom_languages?: string[] | null, country_code?: string | null, device_locale?: string | null, phone_country?: string | null } | null
  const sim = row?.phone_country && /^[A-Za-z]{2}$/.test(row.phone_country) ? row.phone_country.toUpperCase() : null
  const country = row?.country_code || locale.country || sim
  if (row && (!row.country_code || !row.device_locale) && (country || locale.language)) {
    void db.from('user').update({
      ...(row.country_code ? {} : { country_code: country }),
      ...(row.device_locale ? {} : { device_locale: locale.language }),
      ...(sim ? { sim_country_origin: sim } : {}),
      // A brand-new profile still on the 'en' default adopts the device language.
      ...(!row.device_locale && row.primary_language === 'en' && isLanguageCode(locale.language) ? { primary_language: locale.language } : {})
    } as never).eq('user_id', userId).then(() => {}, () => {})
  }
  const primary = row?.primary_language || (isLanguageCode(locale.language) ? locale.language : 'en')
  const custom = (row?.custom_languages ?? []).filter(isLanguageCode)
  const overrides = ((ov ?? []) as unknown as { language_code: string }[]).map(o => o.language_code)
  return { primary, custom, overrides, country, all: [...new Set([primary, ...custom, ...overrides])] }
}
