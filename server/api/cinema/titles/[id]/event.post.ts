import { getOptionalUser } from '~/server/utils/auth'
import { enforceRateLimit } from '~/server/utils/rate-limit'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { entitlement, loadTitle, requestCountry } from '~/server/utils/cinema'

const EVENTS = new Set(['play', 'progress', 'complete', 'like', 'share'])

/** Playback analytics: plays, watch time / resume position, completions, likes, shares. */
export default defineEventHandler(async (event) => {
  const user = await getOptionalUser(event)
  const body = await readBody<{ event?: string, seconds?: number, device?: string }>(event)
  const name = String(body?.event)
  if (!EVENTS.has(name)) throw createError({ statusCode: 400, statusMessage: 'Unknown event' })
  await enforceRateLimit(event, 'cinema:event', { limit: 120, windowMs: 60_000 }, user?.id)
  const t = await loadTitle(String(getRouterParam(event, 'id')))
  if (t.status !== 'published') throw createError({ statusCode: 404, statusMessage: 'Title not found' })
  const needsAccess = name === 'play' || name === 'complete' || name === 'progress'
  const entitled = needsAccess && (await entitlement(user?.id ?? null, t)).entitled
  if (needsAccess ? !entitled && !(name === 'progress' && user) : !user) {
    throw createError({ statusCode: 403, statusMessage: 'Not allowed' })
  }
  const seconds = Math.max(0, Math.round(Number(body?.seconds) || 0))
  // A subscription that lapses mid-film still saves the resume point, but adds nothing to watch time.
  if (name === 'progress' && !entitled) {
    const { error } = await getServiceClient().from('media_progress' as never)
      .upsert({ user_id: user!.id, title_id: t.id, position_s: seconds, updated_at: new Date().toISOString() } as never, { onConflict: 'user_id,title_id' })
    if (error) throw createError({ statusCode: 400, statusMessage: 'Not recorded' })
    return { ok: true }
  }
  const { error } = await getServiceClient().rpc('cinema_track' as never, {
    p_title: t.id, p_user: user?.id ?? null, p_event: name,
    p_seconds: seconds, p_country: requestCountry(event),
    p_device: String(body?.device || '').slice(0, 20) || null
  } as never)
  if (error) throw createError({ statusCode: 400, statusMessage: 'Not recorded' })
  return { ok: true }
})
