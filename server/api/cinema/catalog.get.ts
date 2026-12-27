import { getOptionalUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'
import {
  TITLE_COLUMNS, ageAllows, effectiveAccess, publicTitle, requestCountry, scoreTitle, viewerAge, type TitleRow
} from '~/server/utils/cinema'

/** Rows for the Movies & Films / Music Videos tabs, or a filtered search when `q`/filters are set. */
export default defineEventHandler(async (event) => {
  const q = getQuery(event)
  const kind = q.kind === 'music' ? 'music' : 'movie'
  const search = String(q.q ?? '').trim().slice(0, 80)
  const genre = String(q.genre ?? '').trim().toLowerCase()
  const language = String(q.language ?? '').trim().toLowerCase()
  const access = ['free', 'subscription', 'paid'].includes(String(q.access)) ? String(q.access) : ''
  const user = await getOptionalUser(event)
  const db = getServiceClient()

  let query = db.from('media_titles' as never).select(TITLE_COLUMNS).eq('kind', kind).eq('status', 'published')
  if (search) {
    const s = search.replace(/[%_,()]/g, ' ')
    query = query.or(`title.ilike.%${s}%,credits.ilike.%${s}%`)
  }
  if (genre) query = query.contains('genres', [genre])
  if (language) query = query.eq('language', language)
  const [{ data: rows }, me, progress] = await Promise.all([
    query.order('published_at', { ascending: false }).limit(400),
    user ? db.from('user').select('birth_date').eq('user_id', user.id).maybeSingle() : Promise.resolve({ data: null }),
    user
      ? db.from('media_progress' as never).select('title_id, position_s, completed, updated_at').eq('user_id', user.id).order('updated_at', { ascending: false }).limit(30)
      : Promise.resolve({ data: [] })
  ])
  const profile = (me as { data: { birth_date?: string | null } | null }).data
  const age = viewerAge(profile?.birth_date)
  const ctx = { country: requestCountry(event), language: String(getQuery(event).lang || getHeader(event, 'accept-language') || '').slice(0, 2).toLowerCase() || null }
  let titles = ((rows ?? []) as TitleRow[]).filter(t => ageAllows(t.age_rating, age))
  if (access) titles = titles.filter(t => effectiveAccess(t) === access)

  const ranked = [...titles].sort((a, b) => scoreTitle(b, ctx) - scoreTitle(a, ctx))
  const pub = (list: TitleRow[]) => list.slice(0, 24).map(publicTitle)
  if (search || genre || language || access) return { results: pub(ranked), rows: [] }

  const byId = new Map(titles.map(t => [t.id, t]))
  const prog = ((progress as { data: { title_id: string, position_s: number, completed: boolean }[] | null }).data ?? [])
  const cont = prog.filter(p => !p.completed && byId.has(p.title_id)).map(p => ({ ...publicTitle(byId.get(p.title_id)!), position_s: p.position_s }))
  const watchedGenres = new Set(prog.flatMap(p => byId.get(p.title_id)?.genres ?? []))
  const forYou = watchedGenres.size ? ranked.filter(t => t.genres.some(g => watchedGenres.has(g)) && !prog.some(p => p.title_id === t.id)) : []
  const local = ctx.country ? ranked.filter(t => t.country === ctx.country) : []
  const genres = [...new Set(titles.flatMap(t => t.genres))].slice(0, 30)
  const languages = [...new Set(titles.map(t => t.language).filter(Boolean))] as string[]

  return {
    genres, languages,
    rows: [
      { key: 'continue', title: kind === 'movie' ? 'Continue watching' : 'Continue listening', items: cont.slice(0, 24) },
      { key: 'trending', title: ctx.country ? `Trending in ${ctx.country}` : 'Trending', items: pub(local.length >= 4 ? local : ranked) },
      { key: 'for_you', title: 'Recommended for you', items: pub(forYou) },
      { key: 'new', title: 'New releases', items: pub(titles) },
      { key: 'free', title: 'Free to watch', items: pub(ranked.filter(t => effectiveAccess(t) === 'free')) },
      { key: 'premium', title: 'Premium & VIP releases', items: pub(ranked.filter(t => effectiveAccess(t) !== 'free')) },
      ...(ctx.language ? [{ key: 'language', title: 'In your language', items: pub(ranked.filter(t => t.language === ctx.language)) }] : [])
    ].filter(r => r.items.length)
  }
})
