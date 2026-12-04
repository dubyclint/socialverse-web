import { readBody } from 'h3'
import { requireUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { isLanguageCode, MAX_CUSTOM_LANGUAGES } from '~/shared/languages'

/**
 * Sets primary + up to 5 extra content languages. Each newly added language opens a
 * 24-hour hard-priority window (user_language_overrides), then the feed normalizes to 50:50.
 */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<{ primary?: string, custom?: string[] }>(event)
  const primary = String(body?.primary ?? '')
  if (!isLanguageCode(primary)) throw createError({ statusCode: 400, statusMessage: 'Choose a supported primary language' })
  const custom = [...new Set((Array.isArray(body?.custom) ? body.custom : []).map(String))].filter(c => c !== primary)
  if (custom.length > MAX_CUSTOM_LANGUAGES) throw createError({ statusCode: 400, statusMessage: `You can add up to ${MAX_CUSTOM_LANGUAGES} languages` })
  if (!custom.every(isLanguageCode)) throw createError({ statusCode: 400, statusMessage: 'Only official national languages can be added' })

  const db = getServiceClient()
  const { data: before } = await db.from('user').select('primary_language, custom_languages' as never).eq('user_id', user.id).maybeSingle()
  const prev = before as unknown as { primary_language?: string, custom_languages?: string[] } | null
  const had = new Set([prev?.primary_language, ...(prev?.custom_languages ?? [])])
  const { error } = await db.from('user').update({ primary_language: primary, custom_languages: custom } as never).eq('user_id', user.id)
  if (error) throw createError({ statusCode: 500, statusMessage: 'Could not save languages' })
  const added = [primary, ...custom].filter(c => !had.has(c))
  if (added.length) await db.from('user_language_overrides' as never).insert(added.map(language_code => ({ user_id: user.id, language_code })) as never)
  return { primary, custom, overrides: added }
})
