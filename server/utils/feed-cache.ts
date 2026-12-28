import { createHash } from 'node:crypto'
import { getServiceClient } from '~/server/utils/supabase-admin'

// Truncating the id list made different author sets share a cache entry, so new authors showed as "Unknown user".
const idSetKey = (ids: string[]) => createHash('sha1').update([...ids].sort().join(',')).digest('hex')
import type { FeedTab } from '~/server/utils/feed-ranker'

export interface CandidatePost {
  id: string
  user_id: string
  content: string
  media_urls: string[] | null
  hashtags: string[] | null
  likes_count: number
  comments_count: number
  shares_count: number
  views_count?: number | null
  created_at: string
  title: string | null
  page_id: string | null
  language: string | null
  country: string | null
  language_tag?: string | null
  country_code?: string | null
  view_velocity?: number | null
  prev_view_velocity?: number | null
  momentum_score?: number | null
  momentum_retained?: boolean | null
  is_admin_pushed?: boolean | null
  is_universal_audio?: boolean | null
  comments_locked?: boolean | null
  post_style?: unknown
  sound_title_id?: string | null
}

export interface CandidateAuthor {
  user_id: string
  verified_type: string | null
  username: string | null
  display_name: string | null
  full_name: string | null
  avatar_url: string | null
  is_verified: boolean | null
}

const CANDIDATE_TTL_SECONDS = 60
const AUTHOR_TTL_SECONDS = 300

export const CANDIDATE_COLUMNS =
  'id, user_id, content, media_urls, hashtags, likes_count, comments_count, shares_count, views_count, created_at, title, page_id, language, country, language_tag, country_code, view_velocity, prev_view_velocity, momentum_score, momentum_retained, is_admin_pushed, is_universal_audio, comments_locked, post_style, sound_title_id'

/**
 * Public posts only — the pool is shared between viewers, so anything with
 * restricted visibility must be read through the viewer's own RLS client
 * instead of this cache. Only the scoring is personal, so one cached read
 * serves every viewer for the TTL rather than re-reading a few hundred rows on
 * each scroll page.
 *
 * Nitro's cache driver is configurable, so pointing this at Redis later is a
 * `nitro.storage` change and needs no code edits here.
 */
export const getCandidatePool = defineCachedFunction(
  async (poolSize: number, _tab: FeedTab): Promise<CandidatePost[]> => {
    const client = getServiceClient()
    const base = () => client.from('posts').select(CANDIDATE_COLUMNS).eq('is_draft', false).is('scheduled_at', null).eq('privacy', 'public')
    // Fresh posts plus "significant" posts that keep their slot while momentum holds (Momentum Persistence).
    const [{ data, error }, { data: retained }] = await Promise.all([
      base().order('created_at', { ascending: false }).limit(poolSize),
      base().eq('momentum_retained' as never, true as never).order('momentum_score' as never, { ascending: false }).limit(50)
    ])

    if (error) throw createError({ statusCode: 500, statusMessage: error.message })
    const rows = (data ?? []) as unknown as CandidatePost[]
    const ids = new Set(rows.map(r => r.id))
    for (const r of (retained ?? []) as unknown as CandidatePost[]) if (!ids.has(r.id)) rows.push(r)
    return rows
  },
  {
    name: 'feed-candidates',
    maxAge: CANDIDATE_TTL_SECONDS,
    getKey: (poolSize: number, tab: FeedTab) => `${tab}:${poolSize}`
  }
)

/** Author profiles change rarely; cached per author id set. */
export const getAuthors = defineCachedFunction(
  async (authorIds: string[]): Promise<CandidateAuthor[]> => {
    if (!authorIds.length) return []
    const client = getServiceClient()
    const { data, error } = await client
      .from('user')
      .select('user_id, username, display_name, full_name, avatar_url, is_verified, verified_type')
      .in('user_id', authorIds)

    if (error) throw createError({ statusCode: 500, statusMessage: error.message })
    return data ?? []
  },
  {
    name: 'feed-authors-v3',
    maxAge: AUTHOR_TTL_SECONDS,
    getKey: (authorIds: string[]) => idSetKey(authorIds)
  }
)

export interface CandidatePageAuthor {
  id: string
  is_verified: boolean | null
  verified_type: string | null
  handle: string
  name: string
  avatar_url: string | null
}

export const getPageAuthors = defineCachedFunction(
  async (pageIds: string[]): Promise<CandidatePageAuthor[]> => {
    if (!pageIds.length) return []
    const { data, error } = await getServiceClient()
      .from('pages')
      .select('id, handle, name, avatar_url, is_verified, verified_type')
      .in('id', pageIds)
    if (error) throw createError({ statusCode: 500, statusMessage: error.message })
    return data ?? []
  },
  {
    name: 'feed-page-authors-v3',
    maxAge: AUTHOR_TTL_SECONDS,
    getKey: (pageIds: string[]) => idSetKey(pageIds)
  }
)
