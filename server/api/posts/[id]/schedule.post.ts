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
  const { data } = await db.from('posts').select('id, user_id, page_id, scheduled_at, content, privacy, hashtags, media_urls').eq('id', id).maybeSingle()
  const post = data as { id: string, user_id: string, page_id: string | null, scheduled_at: string | null, content: string | null, privacy: string | null, hashtags: string[] | null, media_urls: string[] | null } | null
  const pageId = actingPageId(event)
  if (!post || post.user_id !== user.id || (post.page_id ?? null) !== pageId) throw createError({ statusCode: 404, statusMessage: 'Post not found' })
  if (!post.scheduled_at) throw createError({ statusCode: 400, statusMessage: 'This post is already published' })

  const now = new Date().toISOString()
  let patch: Record<string, unknown>
  if (body?.action === 'publish') patch = { scheduled_for: post.scheduled_at, scheduled_at: null, created_at: now, updated_at: now }
  else if (body?.action === 'cancel') {
    // Move it back to the author's drafts (post_drafts), then remove the unpublished post.
    const { data: draft, error: draftError } = await db.from('post_drafts').insert({
      user_id: user.id, content: post.content ?? '', privacy: post.privacy ?? 'public', tags: post.hashtags ?? [], mentions: [], media_urls: post.media_urls ?? []
    }).select('id').single()
    if (draftError) throw createError({ statusCode: 500, statusMessage: draftError.message })
    const { error: delError } = await db.from('posts').delete().eq('id', id).not('scheduled_at', 'is', null)
    if (delError) {
      await db.from('post_drafts').delete().eq('id', draft.id)
      throw createError({ statusCode: 500, statusMessage: delError.message })
    }
    return { ok: true, draftId: draft.id }
  }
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
