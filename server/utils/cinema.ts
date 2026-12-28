import { createError, getHeader, type H3Event } from 'h3'
import { getKyc } from '~/server/utils/kyc'
import { getServiceClient } from '~/server/utils/supabase-admin'

export const CINEMA_BUCKET = 'cinema'
export type CinemaKind = 'movie' | 'music'
export type CinemaAccess = 'free' | 'subscription' | 'paid'

export interface CinemaSettings {
  subscription_price_pew: number
  movie_base_price_pew: number
  music_base_price_pew: number
  margin_min_pct: number
  margin_max_pct: number
  creator_share_pct: number
  escrow_days: number
  auto_free_min_months: number
  auto_free_max_months: number
  ads_on_free: boolean
}

export const DEFAULT_CINEMA: CinemaSettings = {
  subscription_price_pew: 500, movie_base_price_pew: 200, music_base_price_pew: 50,
  margin_min_pct: 0, margin_max_pct: 100, creator_share_pct: 70, escrow_days: 7,
  auto_free_min_months: 6, auto_free_max_months: 120, ads_on_free: true
}

export const CINEMA_LIMITS: Record<Exclude<keyof CinemaSettings, 'ads_on_free'>, [number, number]> = {
  subscription_price_pew: [1, 1_000_000], movie_base_price_pew: [1, 1_000_000], music_base_price_pew: [1, 1_000_000],
  margin_min_pct: [0, 1000], margin_max_pct: [0, 1000], creator_share_pct: [0, 100], escrow_days: [0, 90],
  auto_free_min_months: [1, 120], auto_free_max_months: [1, 120]
}

export const getCinemaSettings = async (): Promise<CinemaSettings> => {
  const { data } = await getServiceClient().from('platform_configurations')
    .select('config_values').eq('config_key', 'cinema_settings').maybeSingle()
  return { ...DEFAULT_CINEMA, ...((data?.config_values as Partial<CinemaSettings> | null) ?? {}) }
}

export const priceFor = (s: CinemaSettings, kind: CinemaKind, marginPct: number) => {
  const base = kind === 'movie' ? s.movie_base_price_pew : s.music_base_price_pew
  const m = Math.min(Math.max(marginPct, s.margin_min_pct), s.margin_max_pct)
  return { margin: m, price: Math.round(base * (1 + m / 100) * 100) / 100 }
}

/** Auto-free date `months` from now; 0/null means never. */
export const autoFreeAt = (s: CinemaSettings, months: unknown): string | null => {
  const n = Number(months)
  if (!n) return null
  const m = Math.min(Math.max(Math.round(n), s.auto_free_min_months), s.auto_free_max_months)
  const d = new Date()
  d.setMonth(d.getMonth() + m)
  return d.toISOString()
}

export interface TitleRow {
  id: string, creator_id: string, kind: CinemaKind, title: string, description: string | null, credits: string | null
  genres: string[], language: string | null, country: string | null, age_rating: string, duration_s: number | null
  video_path: string, poster_url: string | null, access: CinemaAccess, price_pew: number, margin_pct: number
  auto_free_at: string | null, status: string, plays: number, completes: number, likes: number, shares: number
  unlocks: number, watch_seconds: number, revenue_pew: number, created_at: string, published_at: string | null
  review_note?: string | null, rights?: Record<string, unknown>
  allow_sound_reuse?: boolean, hls_status?: string, hls_path?: string | null, sound_path?: string | null
}

export const TITLE_COLUMNS = 'id, creator_id, kind, title, description, credits, genres, language, country, age_rating, duration_s, video_path, poster_url, access, price_pew, margin_pct, auto_free_at, status, plays, completes, likes, shares, unlocks, watch_seconds, revenue_pew, created_at, published_at, allow_sound_reuse, hls_status, hls_path, sound_path'

export const effectiveAccess = (t: Pick<TitleRow, 'access' | 'auto_free_at'>): CinemaAccess =>
  t.access !== 'free' && t.auto_free_at && new Date(t.auto_free_at).getTime() <= Date.now() ? 'free' : t.access

export const requestCountry = (event: H3Event) =>
  String(getHeader(event, 'cf-ipcountry') || getHeader(event, 'x-vercel-ip-country') || '').slice(0, 2).toUpperCase() || null

export const viewerAge = (birth: string | null | undefined): number | null => {
  if (!birth) return null
  const b = new Date(birth)
  if (Number.isNaN(b.getTime())) return null
  return Math.floor((Date.now() - b.getTime()) / (365.25 * 86_400_000))
}

/** Unknown ages only see titles rated 16 and under; minors only titles for their age. */
export const ageAllows = (rating: string, age: number | null) =>
  rating === 'all' || (age === null ? rating !== '18' : age >= Number(rating))

/** Engagement, conversion, completion, freshness, and viewer language/country affinity. */
export const scoreTitle = (t: TitleRow, ctx: { country: string | null, language: string | null }) => {
  const plays = Math.max(t.plays, 1)
  const completion = t.completes / plays
  const engagement = Math.log1p(t.plays) + 2 * Math.log1p(t.likes) + 3 * Math.log1p(t.shares) + 4 * Math.log1p(t.unlocks) + 3 * completion
  const ageDays = (Date.now() - new Date(t.published_at ?? t.created_at).getTime()) / 86_400_000
  const freshness = 1 / Math.pow(1 + ageDays / 7, 0.8)
  const local = (ctx.country && t.country === ctx.country ? 1.3 : 1) * (ctx.language && t.language === ctx.language ? 1.25 : 1)
  return (1 + engagement) * freshness * local
}

export const entitlement = async (userId: string | null, t: TitleRow) => {
  const access = effectiveAccess(t)
  if (access === 'free') return { access, entitled: true, reason: 'free' as const }
  if (!userId) return { access, entitled: false, reason: 'signin' as const }
  if (t.creator_id === userId) return { access, entitled: true, reason: 'owner' as const }
  const db = getServiceClient()
  if (access === 'paid') {
    const { data } = await db.from('media_unlocks' as never).select('title_id').eq('user_id', userId).eq('title_id', t.id).maybeSingle()
    return { access, entitled: Boolean(data), reason: data ? 'unlocked' as const : 'locked' as const }
  }
  const { data } = await db.from('media_subscriptions' as never).select('expires_at').eq('user_id', userId).maybeSingle()
  const ok = Boolean(data && new Date((data as { expires_at: string }).expires_at).getTime() > Date.now())
  return { access, entitled: ok, reason: ok ? 'subscribed' as const : 'subscribe' as const }
}

export const publicTitle = (t: TitleRow) => ({
  id: t.id, kind: t.kind, title: t.title, description: t.description, credits: t.credits, genres: t.genres,
  language: t.language, country: t.country, age_rating: t.age_rating, duration_s: t.duration_s, poster_url: t.poster_url,
  access: effectiveAccess(t), price_pew: Number(t.price_pew), auto_free_at: t.auto_free_at, creator_id: t.creator_id,
  plays: t.plays, likes: t.likes, published_at: t.published_at,
  sound_reusable: t.kind === 'music' && t.status === 'published' && Boolean(t.allow_sound_reuse && t.sound_path)
})

/** Movies and music uploads need completed KYC and the verified badge. */
export const requireCinemaCreator = async (userId: string) => {
  const [kyc, { data: me }] = await Promise.all([
    getKyc(userId),
    getServiceClient().from('user').select('is_verified').eq('user_id', userId).maybeSingle()
  ])
  if (kyc.status !== 'verified') throw createError({ statusCode: 403, statusMessage: 'Complete KYC verification before uploading movies or music' })
  if (!me?.is_verified) throw createError({ statusCode: 403, statusMessage: 'Get the verified badge before uploading movies or music' })
}

export const walletError = (error: { code?: string, message?: string }) => {
  if (error.code === '23514') return createError({ statusCode: 402, statusMessage: 'Not enough PEW in your wallet' })
  if (error.code === '55006') return createError({ statusCode: 423, statusMessage: 'Your wallet is locked' })
  if (error.code === 'P0002') return createError({ statusCode: 404, statusMessage: 'This title is not available' })
  if (error.code === '22023') return createError({ statusCode: 400, statusMessage: error.message || 'Not allowed' })
  return createError({ statusCode: 500, statusMessage: 'Payment failed, nothing was charged' })
}

export const loadTitle = async (id: string): Promise<TitleRow> => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw createError({ statusCode: 404, statusMessage: 'Title not found' })
  const { data } = await getServiceClient().from('media_titles' as never).select(`${TITLE_COLUMNS}, review_note, rights`).eq('id', id).maybeSingle()
  if (!data) throw createError({ statusCode: 404, statusMessage: 'Title not found' })
  return data as TitleRow
}
