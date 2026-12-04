import { createError, readBody } from 'h3'
import { requireUser } from '~/server/utils/auth'
import { actingPageId } from '~/server/utils/actor'
import { getServiceClient } from '~/server/utils/supabase-admin'

export const MAX_PINNED_POSTS = 3

/** Pin or unpin one of your posts on your profile (or the Page you act as). Max 3. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = getRouterParam(event, 'id')!
  const { pinned } = await readBody<{ pinned?: boolean }>(event)
  const db = getServiceClient()
  const { data: post } = await db.from('posts').select('id, user_id, page_id, pinned_at').eq('id', id).maybeSingle()
  const row = post as { id: string, user_id: string, page_id: string | null, pinned_at: string | null } | null
  const pageId = actingPageId(event)
  if (!row || (row.page_id ? row.page_id !== pageId : row.user_id !== user.id || !!pageId)) {
    throw createError({ statusCode: 404, statusMessage: 'Post not found' })
  }
  if (pinned === true && !row.pinned_at) {
    let q = db.from('posts').select('id', { count: 'exact', head: true }).eq('user_id', row.user_id).not('pinned_at', 'is', null)
    q = row.page_id ? q.eq('page_id', row.page_id) : q.is('page_id', null)
    const { count } = await q
    if ((count ?? 0) >= MAX_PINNED_POSTS) throw createError({ statusCode: 409, statusMessage: `You can pin up to ${MAX_PINNED_POSTS} posts. Unpin one first.` })
  }
  const pinned_at = pinned === true ? (row.pinned_at ?? new Date().toISOString()) : null
  const { error } = await db.from('posts').update({ pinned_at } as never).eq('id', id)
  if (error) throw createError({ statusCode: /pin up to/.test(error.message) ? 409 : 500, statusMessage: error.message })
  return { pinned: !!pinned_at, pinned_at }
})
