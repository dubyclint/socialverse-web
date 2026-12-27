import { getOptionalUser } from '~/server/utils/auth'
import { loadTargetedAds } from '~/server/utils/ads'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { CINEMA_BUCKET, ageAllows, entitlement, getCinemaSettings, loadTitle, publicTitle, viewerAge } from '~/server/utils/cinema'

/** Title details; includes a short-lived playback URL only when the viewer is entitled. */
export default defineEventHandler(async (event) => {
  const user = await getOptionalUser(event)
  const t = await loadTitle(String(getRouterParam(event, 'id')))
  const owner = user?.id === t.creator_id
  if (t.status !== 'published' && !owner) throw createError({ statusCode: 404, statusMessage: 'Title not found' })
  const db = getServiceClient()
  const [ent, settings, me, prog, creator] = await Promise.all([
    entitlement(user?.id ?? null, t),
    getCinemaSettings(),
    user ? db.from('user').select('birth_date').eq('user_id', user.id).maybeSingle() : Promise.resolve({ data: null }),
    user ? db.from('media_progress' as never).select('position_s').eq('user_id', user.id).eq('title_id', t.id).maybeSingle() : Promise.resolve({ data: null }),
    db.from('user').select('username, display_name, avatar_url, is_verified').eq('user_id', t.creator_id).maybeSingle()
  ])
  const age = viewerAge((me.data as { birth_date?: string | null } | null)?.birth_date)
  if (!owner && !ageAllows(t.age_rating, age)) throw createError({ statusCode: 403, statusMessage: `Rated ${t.age_rating}+` })
  let playUrl: string | null = null
  if (ent.entitled) {
    const { data } = await db.storage.from(CINEMA_BUCKET).createSignedUrl(t.video_path, t.kind === 'movie' ? 6 * 3600 : 2 * 3600)
    playUrl = data?.signedUrl ?? null
  }
  const ads = ent.reason === 'free' && settings.ads_on_free && user && !owner
  const ad = ads ? (await loadTargetedAds(event, user.id, 1).catch(() => []))[0] ?? null : null
  return {
    title: { ...publicTitle(t), status: t.status, ...(owner ? { review_note: t.review_note } : {}) },
    creator: creator.data,
    ...ent,
    playUrl,
    position_s: (prog.data as { position_s?: number } | null)?.position_s ?? 0,
    subscription_price_pew: settings.subscription_price_pew,
    ad
  }
})
