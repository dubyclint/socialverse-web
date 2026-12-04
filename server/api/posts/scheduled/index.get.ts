import { requireUser } from '~/server/utils/auth'
import { actingPageId } from '~/server/utils/actor'
import { getServiceClient } from '~/server/utils/supabase-admin'

/** My (or my acting Page's) posts and Veeps waiting to be published. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const pageId = actingPageId(event)
  let q = getServiceClient().from('posts').select('id, content, media_urls, privacy, scheduled_at, created_at')
    .eq('user_id', user.id).not('scheduled_at', 'is', null).order('scheduled_at').limit(200)
  q = pageId ? q.eq('page_id', pageId) : q.is('page_id', null)
  const { data, error } = await q
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return { posts: data ?? [] }
})
