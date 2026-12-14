import { serverSupabaseClient } from '#supabase/server'
import { requireAuth } from '~/server/gateway/auth/auth-bouncer'
import { parseRepostRef } from '~/server/utils/repost'
import { actingPageId, getLikedPostIds } from '~/server/utils/actor'
import type { Database } from '~/types/database.types'

export interface PostDetailView {
  id: string
  title: string | null
  repostOf: string | null
  commentsLocked: boolean
  postStyle: unknown
  content: string
  media: string[]
  tags: string[]
  privacy: string
  createdAt: string
  likesCount: number
  commentsCount: number
  sharesCount: number
  likedByMe: boolean
  isMine: boolean
  author: {
    id: string
    username: string
    name: string
    avatar: string | null
    isVerified: boolean
    type: 'USER' | 'PAGE'
  }
}

export default defineEventHandler(async (event): Promise<{ success: boolean, data: PostDetailView }> => {
  const user = await requireAuth(event)
  const postId = getRouterParam(event, 'id')
  if (!postId) throw createError({ statusCode: 400, statusMessage: 'Post id is required' })

  const client = await serverSupabaseClient<Database>(event)

  const { data: post, error } = await client
    .from('posts')
    .select('*')
    .eq('id', postId)
    .maybeSingle()

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  if (!post) throw createError({ statusCode: 404, statusMessage: 'Post not found' })

  const [{ data: author }, { data: page }, liked] = await Promise.all([
    client
      .from('user')
      .select('user_id, username, display_name, full_name, avatar_url, is_verified')
      .eq('user_id', post.user_id)
      .maybeSingle(),
    post.page_id
      ? client.from('pages').select('id, handle, name, avatar_url').eq('id', post.page_id).maybeSingle()
      : Promise.resolve({ data: null }),
    getLikedPostIds(user.id, actingPageId(event), [postId])
  ])

  return {
    success: true,
    data: {
      id: post.id,
      title: parseRepostRef(post.title) ? null : post.title,
      repostOf: parseRepostRef(post.title),
      content: post.content,
      commentsLocked: (post as { comments_locked?: boolean }).comments_locked === true,
      postStyle: (post as { post_style?: unknown }).post_style ?? null,
      media: post.media_urls ?? [],
      tags: post.hashtags ?? [],
      privacy: post.privacy,
      createdAt: post.created_at,
      likesCount: post.likes_count,
      commentsCount: post.comments_count,
      sharesCount: post.shares_count,
      likedByMe: liked.has(postId),
      isMine: post.user_id === user.id,
      author: page
        ? { id: page.id, username: page.handle, name: page.name, avatar: page.avatar_url, isVerified: false, type: 'PAGE' as const }
        : {
        id: post.user_id,
        username: author?.username ?? 'unknown',
        name: author?.full_name || author?.display_name || author?.username || 'Unknown user',
        avatar: author?.avatar_url ?? null,
        isVerified: author?.is_verified === true,
        type: 'USER' as const
      }
    }
  }
})
