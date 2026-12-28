import { requireUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { CINEMA_BUCKET, ageAllows, viewerAge } from '~/server/utils/cinema'

/** Music videos whose creators allow their sound in other posts (first 60 s, clipped to 15 s by the composer). */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const q = getQuery(event)
  const db = getServiceClient()
  let query = db.from('media_titles' as never).select('id, title, credits, poster_url, creator_id, sound_path, age_rating')
    .eq('kind', 'music').eq('status', 'published').eq('allow_sound_reuse', true).not('sound_path', 'is', null)
  const id = String(q.id ?? '')
  if (/^[0-9a-f-]{36}$/i.test(id)) query = query.eq('id', id)
  else {
    const term = String(q.q ?? '').trim().replace(/[%_,()]/g, ' ').slice(0, 60)
    if (term) query = query.or(`title.ilike.%${term}%,credits.ilike.%${term}%`)
  }
  const [{ data }, { data: me }] = await Promise.all([
    // Over-fetch so age-restricted titles don't crowd out eligible ones.
    query.order('published_at', { ascending: false }).limit(150),
    db.from('user').select('birth_date').eq('user_id', user.id).maybeSingle()
  ])
  const age = viewerAge((me as { birth_date?: string | null } | null)?.birth_date)
  const rows = ((data ?? []) as { id: string, title: string, credits: string | null, poster_url: string | null, creator_id: string, sound_path: string, age_rating: string }[])
    .filter(r => ageAllows(r.age_rating, age)).slice(0, 30)
  if (!rows.length) return { sounds: [] }
  const [{ data: signed }, { data: people }] = await Promise.all([
    db.storage.from(CINEMA_BUCKET).createSignedUrls(rows.map(r => r.sound_path), 2 * 3600),
    db.from('user').select('user_id, username').in('user_id', [...new Set(rows.map(r => r.creator_id))])
  ])
  const url = new Map((signed ?? []).map(s => [s.path, s.signedUrl]))
  const name = new Map(((people ?? []) as { user_id: string, username: string }[]).map(p => [p.user_id, p.username]))
  return {
    sounds: rows.filter(r => url.get(r.sound_path)).map(r => ({
      id: r.id, title: r.title, artist: r.credits || `@${name.get(r.creator_id) ?? 'viorp'}`, artwork: r.poster_url, duration: 60, preview_url: url.get(r.sound_path)
    }))
  }
})
