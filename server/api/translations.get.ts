// Admin overrides (translations table) on top of the bundled locales/*.json; cached so page loads don't hit the database.
import { getQuery } from 'h3'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { resolveLocale } from '~/shared/locales'

const TTL_MS = 10 * 60_000
const cache = new Map<string, { rows: Array<{ key: string, value: string }>, until: number }>()

export default defineEventHandler(async (event) => {
  // Only supported codes, so the cache holds at most one entry per app language.
  const lang = resolveLocale(String(getQuery(event).lang || 'en').slice(0, 20))
  const hit = cache.get(lang)
  if (hit && hit.until > Date.now()) return hit.rows
  let rows: Array<{ key: string, value: string }> = []
  try {
    const { data, error } = await getServiceClient().from('translations').select('key, value').eq('language', lang)
    if (!error && Array.isArray(data)) rows = data as typeof rows
  } catch { /* table missing: bundled strings only */ }
  cache.set(lang, { rows, until: Date.now() + TTL_MS })
  setResponseHeader(event, 'cache-control', 'public, max-age=300')
  return rows
})
