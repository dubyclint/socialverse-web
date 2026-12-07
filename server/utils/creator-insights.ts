import { getServiceClient } from '~/server/utils/supabase-admin'

type Db = ReturnType<typeof getServiceClient>
interface PostRow { id: string, content: string | null, media_urls: string[] | null, created_at: string, views_count?: number | null, engaged_views_count?: number | null, likes_count?: number | null, comments_count?: number | null, shares_count?: number | null }
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0)

const MIN_DEMOGRAPHIC_VIEWERS = 5

export const AGE_BUCKETS = [
  { key: '13-25', min: 13, max: 25 }, { key: '26-40', min: 26, max: 40 }, { key: '41-60', min: 41, max: 60 },
  { key: '61-64', min: 61, max: 64 }, { key: '65+', min: 65, max: 200 }
] as const

/**
 * Creator Studio library: per-content earnings, views, engaged views, engagement;
 * traffic sources (feed/profile/page/veep/suggested/…, followers vs non-followers);
 * audience demographics (gender, age buckets, countries) and engagement tips.
 */
export const buildCreatorInsights = async (db: Db, ownerId: string | null, posts: PostRow[], days = 90) => {
  const ids = posts.map(p => p.id)
  if (!ids.length) return { library: [], traffic: { sources: [], followersPct: 0, nonFollowersPct: 0, total: 0 }, demographics: { gender: [], age: [], countries: [] }, tips: ['Publish your first post or Veep to start seeing analytics.'] }
  const since = new Date(Date.now() - days * 86_400_000).toISOString()
  const [{ data: views }, { data: earnings }] = await Promise.all([
    db.from('post_views').select('post_id, viewer_id, surface, country' as never).in('post_id', ids.slice(0, 200)).gte('viewed_at', since).limit(50000),
    db.from('ad_revenue_events' as never).select('post_id, wallet_credit_amount, fund_credit_amount' as never).in('post_id', ids.slice(0, 200)).eq('credited', true).limit(50000)
  ])
  const viewRows = (views ?? []) as unknown as { post_id: string, viewer_id: string | null, surface: string | null, country: string | null }[]

  const earnedByPost = new Map<string, number>()
  for (const e of (earnings ?? []) as unknown as { post_id: string | null, wallet_credit_amount: number | null, fund_credit_amount: number | null }[]) {
    if (!e.post_id) continue
    earnedByPost.set(e.post_id, (earnedByPost.get(e.post_id) ?? 0) + Number(e.wallet_credit_amount ?? 0) + Number(e.fund_credit_amount ?? 0))
  }
  const library = posts.map((p) => {
    const views = Number(p.views_count ?? 0)
    const engagements = Number(p.likes_count ?? 0) + Number(p.comments_count ?? 0) + Number(p.shares_count ?? 0)
    return {
      id: p.id,
      title: (p.content ?? '').slice(0, 80) || 'Untitled',
      thumbnail: p.media_urls?.[0] ?? null,
      created_at: p.created_at,
      views,
      engagedViews: Number(p.engaged_views_count ?? 0),
      likes: Number(p.likes_count ?? 0),
      comments: Number(p.comments_count ?? 0),
      shares: Number(p.shares_count ?? 0),
      engagementRate: pct(engagements, views),
      earnings: Math.round((earnedByPost.get(p.id) ?? 0) * 1e6) / 1e6
    }
  })

  // Traffic sources
  const bySource = new Map<string, number>()
  for (const v of viewRows) bySource.set(v.surface || 'other', (bySource.get(v.surface || 'other') ?? 0) + 1)
  const viewerIds = [...new Set(viewRows.map(v => v.viewer_id).filter((x): x is string => !!x))].slice(0, 5000)
  let followerSet = new Set<string>()
  if (ownerId && viewerIds.length) {
    const { data: f } = await db.from('follows').select('follower_id').eq('following_id', ownerId).in('follower_id', viewerIds.slice(0, 1000))
    followerSet = new Set(((f ?? []) as { follower_id: string }[]).map(r => r.follower_id))
  }
  const known = viewRows.filter(v => v.viewer_id).length
  const fromFollowers = viewRows.filter(v => v.viewer_id && followerSet.has(v.viewer_id)).length
  const total = viewRows.length
  const traffic = {
    total,
    sources: [...bySource.entries()].map(([source, count]) => ({ source, count, pct: pct(count, total) })).sort((a, b) => b.count - a.count),
    followersPct: pct(fromFollowers, known),
    nonFollowersPct: known ? Math.round((100 - pct(fromFollowers, known)) * 10) / 10 : 0
  }

  // Demographics (unique signed-in viewers; country falls back to the view's geo header)
  const { data: people } = viewerIds.length
    ? await db.from('user').select('user_id, gender, birth_date, phone_country' as never).in('user_id', viewerIds.slice(0, 1000))
    : { data: [] }
  const personRows = (people ?? []) as unknown as { user_id: string, gender: string | null, birth_date: string | null, phone_country: string | null }[]
  const gender = new Map<string, number>(); const age = new Map<string, number>(AGE_BUCKETS.map(b => [b.key, 0])); const countries = new Map<string, number>()
  const now = Date.now()
  for (const p of personRows) {
    const g = (p.gender || 'unspecified').toLowerCase()
    gender.set(g, (gender.get(g) ?? 0) + 1)
    if (p.birth_date) {
      const years = Math.floor((now - new Date(p.birth_date).getTime()) / (365.25 * 86_400_000))
      const b = AGE_BUCKETS.find(x => years >= x.min && years <= x.max)
      if (b) age.set(b.key, (age.get(b.key) ?? 0) + 1)
    }
  }
  const viewerCountry = new Map(personRows.map(p => [p.user_id, p.phone_country]))
  for (const v of viewRows) {
    const c = (v.viewer_id && viewerCountry.get(v.viewer_id)) || v.country || 'Unknown'
    countries.set(c, (countries.get(c) ?? 0) + 1)
  }
  const toPct = (m: Map<string, number>) => { const t = [...m.values()].reduce((a, b) => a + b, 0); return [...m.entries()].map(([key, count]) => ({ key, count, pct: pct(count, t) })).sort((a, b) => b.count - a.count) }
  // Too few viewers would let a creator infer one person's hidden gender, age or country.
  if (personRows.length < MIN_DEMOGRAPHIC_VIEWERS || total < MIN_DEMOGRAPHIC_VIEWERS) { gender.clear(); age.clear(); countries.clear() }
  const demographics = { gender: toPct(gender), age: toPct(age).sort((a, b) => AGE_BUCKETS.findIndex(x => x.key === a.key) - AGE_BUCKETS.findIndex(x => x.key === b.key)), countries: toPct(countries).slice(0, 15) }

  // Tips
  const tips: string[] = []
  const avgRate = library.reduce((s, l) => s + l.engagementRate, 0) / library.length
  const best = [...library].sort((a, b) => b.engagementRate - a.engagementRate)[0]
  if (best && best.views >= 20) tips.push(`"${best.title.slice(0, 40)}" has your best engagement (${best.engagementRate}%). Make more like it.`)
  if (traffic.nonFollowersPct >= 60) tips.push('Most views come from non-followers — add a clear call to follow in your captions.')
  if (traffic.followersPct >= 70) tips.push('Most views come from followers — use trending hashtags and Veeps to reach new audiences.')
  if (avgRate < 2 && total > 50) tips.push('Engagement is under 2% — ask a question or add a poll to invite comments.')
  const topCountry = demographics.countries[0]
  if (topCountry && topCountry.key !== 'Unknown' && topCountry.pct >= 40) tips.push(`${topCountry.pct}% of viewers are in ${topCountry.key} — post when that audience is active and consider their language.`)
  if (!(bySource.get('veep'))) tips.push('Try short vertical Veeps; they reach the suggested stream beyond your followers.')
  if (posts.length < 4) tips.push('Post at least 3–4 times a week to build momentum in the feed.')
  return { library, traffic, demographics, tips: tips.slice(0, 5) }
}
