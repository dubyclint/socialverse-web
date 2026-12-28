import { requireUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { loadTitle } from '~/server/utils/cinema'

/** Creator switch: let other people use this music video's sound (15 s clips, credited) in their posts. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const t = await loadTitle(String(getRouterParam(event, 'id')))
  if (t.creator_id !== user.id) throw createError({ statusCode: 403, statusMessage: 'Only the creator can change this' })
  if (t.kind !== 'music') throw createError({ statusCode: 400, statusMessage: 'Only music videos have a reusable sound' })
  const allow = (await readBody<{ allow?: boolean }>(event))?.allow === true
  const { error } = await getServiceClient().from('media_titles' as never).update({ allow_sound_reuse: allow, updated_at: new Date().toISOString() } as never).eq('id', t.id)
  if (error) throw createError({ statusCode: 500, statusMessage: 'Not saved, try again' })
  return { allow_sound_reuse: allow }
})
