import { getServiceClient } from '~/server/utils/supabase-admin'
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
  'id, user_id, content, media_urls, hashtags, likes_count, comments_count, shares_count, views_count, created_at, title, page_id, language, country'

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
    const { data, error } = await client
      .from('posts')
      .select(CANDIDATE_COLUMNS)
      .eq('is_draft', false)
      .is('scheduled_at', null)
      .eq('privacy', 'public')
      .order('created_at', { ascending: false })
      .limit(poolSize)

    if (error) throw createError({ statusCode: 500, statusMessage: error.message })
    return data ?? []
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
    name: 'feed-authors-v2',
    maxAge: AUTHOR_TTL_SECONDS,
    getKey: (authorIds: string[]) => [...authorIds].sort().join(',').slice(0, 512)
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
    name: 'feed-page-authors-v2',
    maxAge: AUTHOR_TTL_SECONDS,
    getKey: (pageIds: string[]) => [...pageIds].sort().join(',').slice(0, 512)
  }
)
