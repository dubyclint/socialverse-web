// FILE: /server/api/posts/user/[userId].get.ts - FIXED
// ============================================================================
// GET POSTS BY USER ID - FIXED: Pagination, privacy filtering, sorting
// ✅ FIXED: Pagination support
// ✅ FIXED: Privacy filtering
// ✅ FIXED: Sorting by date
// ✅ FIXED: Comprehensive error handling
// ============================================================================

import { serverSupabaseClient } from '#supabase/server'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { loadRelationships } from '~/server/utils/social-graph'
import { actingPageId, getLikedPostIds } from '~/server/utils/actor'
import { getOptionalUser } from '~/server/utils/auth'

interface PostsResponse {
  success: boolean
  data?: {
    posts: any[]
    total: number
    page: number
    limit: number
    hasMore: boolean
    locked?: boolean
  }
  message?: string
  error?: string
}

export default defineEventHandler(async (event): Promise<PostsResponse> => {
  try {
    console.log('[Posts User API] Fetching user posts...')

    // ============================================================================
    // STEP 1: Get Supabase client and session
    // ============================================================================
    const supabase = await serverSupabaseClient(event)
    
    const authed = await getOptionalUser(event)
    const session = authed ? { user: authed } : null
    const currentUserId = session?.user?.id

    // ============================================================================
    // STEP 2: Get user ID from route parameter
    // ============================================================================
    const userId = getRouterParam(event, 'userId')
    const query = getQuery(event)

    if (!userId) {
      throw createError({
        statusCode: 400,
        statusMessage: 'User ID is required'
      })
    }

    console.log('[Posts User API] User ID:', userId)

    // ============================================================================
    // STEP 3: Parse pagination parameters
    // ============================================================================
    const page = Math.max(1, parseInt(query.page as string) || 1)
    const limit = Math.min(50, Math.max(1, parseInt(query.limit as string) || 12))
    const offset = (page - 1) * limit

    console.log('[Posts User API] Pagination:', { page, limit, offset })

    // ============================================================================
    // STEP 4: Build privacy filter
    // ============================================================================
    let privacyFilter = ['public']

    if (currentUserId === userId) {
      // User viewing their own posts
      privacyFilter = ['public', 'friends', 'private']
    } else if (currentUserId) {
      // Check if users are friends
      const { data: friendship } = await supabase
        .from('follows')
        .select('id')
        .or(`(follower_id.eq.${currentUserId},following_id.eq.${userId}),(follower_id.eq.${userId},following_id.eq.${currentUserId})`)
        .maybeSingle()

      if (friendship) {
        privacyFilter = ['public', 'friends']
      }
    }

    console.log('[Posts User API] Privacy filter:', privacyFilter)

    // A locked profile keeps its posts to the owner and their PALs.
    if (currentUserId !== userId) {
      const service = getServiceClient()
      const { data: owner } = await service.from('user').select('profile_locked').eq('user_id', userId).maybeSingle()
      if (owner?.profile_locked) {
        const isPal = currentUserId
          ? (await loadRelationships(service, currentUserId, [userId])).get(userId)?.pal_status === 'friends'
          : false
        if (!isPal) {
          return { success: true, data: { posts: [], total: 0, page, limit, hasMore: false, locked: true } }
        }
      }
    }

    // ============================================================================
    // STEP 5: Fetch posts with count
    // ============================================================================
    console.log('[Posts User API] Fetching posts...')

    const { data: rows, error: postsError, count } = await supabase
      .from('posts')
      .select('*', { count: 'exact' })
      .eq('user_id', userId)
      .is('page_id', null)
      .in('privacy', privacyFilter)
      .eq('is_draft', false)
      .is('scheduled_at', null)
      .order('pinned_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)

    if (postsError) {
      console.error('[Posts User API] ❌ Posts fetch error:', postsError.message)
      throw createError({
        statusCode: 500,
        statusMessage: 'Failed to fetch posts: ' + postsError.message
      })
    }

    console.log('[Posts User API] ✅ Posts fetched successfully')

    // Posts render with their author, so resolve it once for the whole page
    // instead of leaving the client to show a raw id.
    const { data: author } = await supabase
      .from('user')
      .select('user_id, username, full_name, display_name, avatar_url, is_verified')
      .eq('user_id', userId)
      .maybeSingle()

    const postIds = (rows || []).map((row: { id: string }) => row.id)
    const likedPostIds = await getLikedPostIds(currentUserId ?? null, actingPageId(event), postIds)

    const posts = (rows || []).map((row: any) => ({
      id: row.id,
      content: row.content ?? '',
      created_at: row.created_at,
      pinned_at: row.pinned_at ?? null,
      comments_locked: row.comments_locked === true,
      post_style: row.post_style ?? null,
      sound_title_id: (row as { sound_title_id?: string | null }).sound_title_id ?? null,
      views_count: row.views_count ?? 0,
      media: row.media_urls ?? [],
      hashtags: row.hashtags ?? [],
      likes_count: row.likes_count ?? 0,
      comments_count: row.comments_count ?? 0,
      shares_count: row.shares_count ?? 0,
      gifts_count: 0,
      repost_of: null,
      liked_by_me: likedPostIds.has(row.id),
      author: author
        ? {
            id: author.user_id,
            username: author.username || 'user',
            full_name: author.full_name || author.display_name || author.username || 'User',
            avatar_url: author.avatar_url,
            verified: author.is_verified === true
          }
        : null
    }))

    // ============================================================================
    // STEP 6: Return response
    // ============================================================================
    const total = count || 0
    const hasMore = (page * limit) < total

    return {
      success: true,
      data: {
        posts,
        total,
        page,
        limit,
        hasMore
      },
      message: 'Posts fetched successfully'
    }

  } catch (err: any) {
    console.error('[Posts User API] ❌ Error:', err.message)
    
    if (err.statusCode) {
      throw err
    }

    throw createError({
      statusCode: 500,
      statusMessage: 'An error occurred while fetching posts',
      data: { details: err.message }
    })
  }
})
