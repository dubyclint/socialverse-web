import { createError, readBody } from 'h3'
import { requireUser } from '~/server/utils/auth'
import { actingPageId } from '~/server/utils/actor'
import { getServiceClient } from '~/server/utils/supabase-admin'

/** Reschedule (`scheduledAt`), publish now (`action: 'publish'`) or cancel to drafts (`action: 'cancel'`). */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = getRouterParam(event, 'id')!
  const body = await readBody<{ scheduledAt?: string, action?: 'publish' | 'cancel' }>(event)
  const db = getServiceClient()
  const { data } = await db.from('posts').select('id, user_id, page_id, scheduled_at').eq('id', id).maybeSingle()
  const post = data as { id: string, user_id: string, page_id: string | null, scheduled_at: string | null } | null
  const pageId = actingPageId(event)
  if (!post || post.user_id !== user.id || (post.page_id ?? null) !== pageId) throw createError({ statusCode: 404, statusMessage: 'Post not found' })
  if (!post.scheduled_at) throw createError({ statusCode: 400, statusMessage: 'This post is already published' })

  const now = new Date().toISOString()
  let patch: Record<string, unknown>
  if (body?.action === 'publish') patch = { scheduled_for: post.scheduled_at, scheduled_at: null, created_at: now, updated_at: now }
  else if (body?.action === 'cancel') patch = { scheduled_at: null, is_draft: true, updated_at: now }
  else {
    const at = new Date(String(body?.scheduledAt))
    if (Number.isNaN(at.getTime()) || at.getTime() <= Date.now()) throw createError({ statusCode: 400, statusMessage: 'Pick a time in the future' })
    if (at.getTime() > Date.now() + 365 * 86_400_000) throw createError({ statusCode: 400, statusMessage: 'Posts can be scheduled up to 1 year ahead' })
    patch = { scheduled_at: at.toISOString(), updated_at: now }
  }
  const { error } = await db.from('posts').update(patch as never).eq('id', id)
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return { ok: true, ...patch }
})
