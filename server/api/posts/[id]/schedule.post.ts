import { createError, readBody } from 'h3'
import { requireUser } from '~/server/utils/auth'
import { actingPageId } from '~/server/utils/actor'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { validateScheduleTime } from '~/server/utils/schedule'

/**
 * Manage a scheduled post: reschedule (`scheduledAt`) and/or edit its text (`content`), publish now
 * (`action: 'publish'`), cancel to drafts (`action: 'cancel'`) or delete it (`action: 'delete'`).
 */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = getRouterParam(event, 'id')!
  const body = await readBody<{ scheduledAt?: string, content?: string, action?: 'publish' | 'cancel' | 'delete' }>(event)
  const db = getServiceClient()
  const { data } = await db.from('posts').select('id, user_id, page_id, scheduled_at, content, privacy, hashtags, media_urls').eq('id', id).maybeSingle()
  const post = data as { id: string, user_id: string, page_id: string | null, scheduled_at: string | null, content: string | null, privacy: string | null, hashtags: string[] | null, media_urls: string[] | null } | null
  const pageId = actingPageId(event)
  if (!post || post.user_id !== user.id || (post.page_id ?? null) !== pageId) throw createError({ statusCode: 404, statusMessage: 'Post not found' })
  if (!post.scheduled_at) throw createError({ statusCode: 400, statusMessage: 'This post is already published' })

  const now = new Date().toISOString()
  let patch: Record<string, unknown>
  if (body?.action === 'publish') patch = { scheduled_for: post.scheduled_at, scheduled_at: null, created_at: now, updated_at: now }
  else if (body?.action === 'delete') {
    const { error: delError } = await db.from('posts').delete().eq('id', id).not('scheduled_at', 'is', null)
    if (delError) throw createError({ statusCode: 500, statusMessage: delError.message })
    return { ok: true, deleted: true }
  }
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
    patch = { updated_at: now }
    if (body?.scheduledAt !== undefined) patch.scheduled_at = validateScheduleTime(body.scheduledAt)
    if (body?.content !== undefined) {
      const content = String(body.content).trim()
      if (!content && !post.media_urls?.length) throw createError({ statusCode: 400, statusMessage: 'Post content cannot be empty' })
      if (content.length > 5000) throw createError({ statusCode: 400, statusMessage: 'Post content exceeds 5000 character limit' })
      patch.content = content
    }
  }
  const { error } = await db.from('posts').update(patch as never).eq('id', id)
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return { ok: true, ...patch }
})
