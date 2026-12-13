import { createError, readBody } from 'h3'
import { requireUser } from '~/server/utils/auth'
import { actingPageId } from '~/server/utils/actor'
import { getServiceClient } from '~/server/utils/supabase-admin'

/** Turn commenting off or on for one of your posts (or the Page you act as). */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = getRouterParam(event, 'id')!
  const { locked } = await readBody<{ locked?: boolean }>(event)
  const db = getServiceClient()
  const { data } = await db.from('posts').select('id, user_id, page_id').eq('id', id).maybeSingle()
  const row = data as { id: string, user_id: string, page_id: string | null } | null
  const pageId = actingPageId(event)
  if (!row || (row.page_id ? row.page_id !== pageId : row.user_id !== user.id || !!pageId)) {
    throw createError({ statusCode: 404, statusMessage: 'Post not found' })
  }
  const { error } = await db.from('posts').update({ comments_locked: locked === true } as never).eq('id', id)
  if (error) throw createError({ statusCode: 500, statusMessage: 'Could not update commenting' })
  return { comments_locked: locked === true }
})
