import { requireUser } from '~/server/utils/auth'
import { loadViewerLanguages } from '~/server/utils/viewer-languages'
import { viewerLocale } from '~/server/utils/feed-ranker'
import { CORE_LANGUAGES, MAX_CUSTOM_LANGUAGES, OFFICIAL_LANGUAGES } from '~/shared/languages'

/** The caller's content-language profile plus the selectable registry. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const langs = await loadViewerLanguages(user.id, viewerLocale(event))
  return { ...langs, core: CORE_LANGUAGES, official: OFFICIAL_LANGUAGES, max: MAX_CUSTOM_LANGUAGES }
})
