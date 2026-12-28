import { requireUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { TITLE_COLUMNS, effectiveAccess, type TitleRow } from '~/server/utils/cinema'

/** Creator Studio for movies & music: per-title stats, escrow and paid-out earnings, audience countries. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const db = getServiceClient()
  const { data: rows } = await db.from('media_titles' as never).select(`${TITLE_COLUMNS}, review_note`).eq('creator_id', user.id).order('created_at', { ascending: false }).limit(200)
  const titles = (rows ?? []) as TitleRow[]
  const ids = titles.map(t => t.id)
  const [{ data: earnings }, { data: events }] = ids.length
    ? await Promise.all([
      db.from('media_earnings' as never).select('title_id, amount, status').eq('creator_id', user.id),
      db.from('media_events' as never).select('title_id, country, device').in('title_id', ids).eq('event', 'play').gte('created_at', new Date(Date.now() - 90 * 86_400_000).toISOString()).limit(20000)
    ])
    : [{ data: [] }, { data: [] }]
  const e = (earnings ?? []) as { title_id: string, amount: number, status: string }[]
  const sum = (status: string, id?: string) => e.filter(x => x.status === status && (!id || x.title_id === id)).reduce((a, x) => a + Number(x.amount), 0)
  const tally = (key: 'country' | 'device') => {
    const m = new Map<string, number>()
    for (const r of (events ?? []) as { country: string | null, device: string | null }[]) m.set(r[key] || 'unknown', (m.get(r[key] || 'unknown') ?? 0) + 1)
    const total = [...m.values()].reduce((a, b) => a + b, 0) || 1
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => ({ key: k, pct: Math.round(n * 100 / total) }))
  }
  return {
    held: sum('held'), released: sum('released'),
    countries: tally('country'), devices: tally('device'),
    titles: titles.map(t => ({
      id: t.id, kind: t.kind, title: t.title, status: t.status, review_note: t.review_note, access: effectiveAccess(t),
      set_access: t.access, price_pew: Number(t.price_pew), margin_pct: Number(t.margin_pct), auto_free_at: t.auto_free_at,
      poster_url: t.poster_url, plays: t.plays, completes: t.completes, likes: t.likes, shares: t.shares, unlocks: t.unlocks,
      completion_pct: t.plays ? Math.round(t.completes * 100 / t.plays) : 0, watch_hours: Math.round(t.watch_seconds / 36) / 100,
      revenue_pew: Number(t.revenue_pew), allow_sound_reuse: Boolean(t.allow_sound_reuse), hls_status: t.hls_status, held: sum('held', t.id), released: sum('released', t.id), created_at: t.created_at
    }))
  }
})
