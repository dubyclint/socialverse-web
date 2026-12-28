import type { Json } from '~/types/database.types'
import { QUOTE_MAX_CHARS, parsePostStyle } from '~/shared/post-style'
// FILE: /server/api/posts/create.post.ts - FIXED
// ============================================================================
// CREATE POST ENDPOINT - Handle post creation with all features
// ✅ FIXED: Content validation
// ✅ FIXED: Privacy settings
// ✅ FIXED: Media handling
// ✅ FIXED: Scheduled posts
// ✅ FIXED: Draft saving
// ============================================================================

import { serverSupabaseClient } from '#supabase/server'
import { notifyMentions } from '~/server/utils/mention-notify'
import { resolveActor } from '~/server/utils/actor'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { viewerLocale } from '~/server/utils/feed-ranker'
import { isPostLanguageCode } from '~/shared/languages'
import { assertAllowed } from '~/server/utils/staff'
import { getOptionalUser } from '~/server/utils/auth'
import { validateScheduleTime } from '~/server/utils/schedule'

interface CreatePostRequest {
  content: string
  privacy: 'public' | 'friends' | 'private'
  tags?: string[]
  mentions?: string[]
  media?: Array<{
    url: string
    type: string
  }>
  scheduledAt?: string
  languageTag?: string | null
  saveAsDraft?: boolean
  /** Text-on-colour quote post: { type: 'quote', bg: <QUOTE_BACKGROUNDS key> }. */
  style?: unknown
  /** Client-generated post id, so a retried publish after a network/deploy error never creates a duplicate. */
  clientId?: string
  /** Viorp music video whose sound was mixed into this post's media (credited, rights-checked). */
  soundTitleId?: string
}

interface CreatePostResponse {
  success: boolean
  data?: any
  message?: string
  error?: string
}

export default defineEventHandler(async (event): Promise<CreatePostResponse> => {
  try {
    console.log('[Posts Create API] Processing post creation...')

    // ============================================================================
    // STEP 1: Authentication
    // ============================================================================
    const supabase = await serverSupabaseClient(event)
    
    const authed = await getOptionalUser(event)
    const session = authed ? { user: authed } : null
    const sessionError = null

    if (sessionError || !session?.user) {
      console.error('[Posts Create API] ❌ Unauthorized')
      throw createError({
        statusCode: 401,
        statusMessage: 'Unauthorized'
      })
    }

    const userId = session.user.id
    await assertAllowed(userId, 'post')
    console.log('[Posts Create API] User ID:', userId)

    // Posting as a Page needs OWNER or MANAGER; moderators only engage.
    const actor = await resolveActor(event)
    if (actor.type === 'PAGE' && actor.role !== 'OWNER' && actor.role !== 'MANAGER') {
      throw createError({ statusCode: 403, statusMessage: 'Moderators cannot post as this Page' })
    }
    const pageId = actor.type === 'PAGE' ? actor.id : null

    // ============================================================================
    // STEP 2: Read request body
    // ============================================================================
    const body = await readBody<CreatePostRequest>(event)
    console.log('[Posts Create API] Post data:', {
      contentLength: body.content?.length,
      privacy: body.privacy,
      mediaCount: body.media?.length || 0,
      tags: body.tags?.length || 0,
      mentions: body.mentions?.length || 0,
      saveAsDraft: body.saveAsDraft
    })

    // ============================================================================
    // STEP 3: Validate content
    // ============================================================================
    // A post needs either text or media; media-only posts are valid.
    const hasMedia = Array.isArray(body.media) && body.media.length > 0
    if ((!body.content || body.content.trim().length === 0) && !hasMedia) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Add something to post'
      })
    }

    if ((body.content?.length ?? 0) > 5000) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Post content exceeds 5000 character limit'
      })
    }

    // ============================================================================
    // STEP 4: Validate privacy
    // ============================================================================
    const validPrivacy = ['public', 'friends', 'private']
    const privacy = body.privacy || 'public'

    if (!validPrivacy.includes(privacy)) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Invalid privacy setting'
      })
    }

    // ============================================================================
    // STEP 5: Validate scheduled time
    // ============================================================================
    const scheduledAt = body.scheduledAt ? validateScheduleTime(body.scheduledAt) : null

    console.log('[Posts Create API] ✅ Validation passed')

    // ============================================================================
    // STEP 6: Create post
    // ============================================================================
    console.log('[Posts Create API] Creating post...')

    // Page posts are written with the service role after the RBAC check above;
    // the posts_set_author trigger derives author_type/author_id from page_id.
    const writer = pageId ? getServiceClient() : supabase
    const locale = viewerLocale(event)
    // `language` is ISO 639-1 only (posts_language_check); "No language" (zxx) lives in language_tag alone.
    const postLanguage = isPostLanguageCode(body.languageTag) ? body.languageTag : locale.language
    let postCountry = locale.country
    if (!postCountry) {
      const { data: author } = await getServiceClient().from('user').select('phone_country').eq('user_id', userId).maybeSingle()
      postCountry = author?.phone_country && /^[A-Z]{2}$/.test(author.phone_country) ? author.phone_country : null
    }
    const clientId = typeof body.clientId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.clientId) ? body.clientId : null
    if (clientId) {
      // The first attempt already went through (its response was lost): return that post instead of a copy.
      const { data: existing } = await getServiceClient().from('posts').select('*').eq('id', clientId).maybeSingle()
      if (existing) {
        if (existing.user_id !== userId) throw createError({ statusCode: 409, statusMessage: 'Post id already in use' })
        return { success: true, data: existing, message: 'Post created successfully' }
      }
    }
    const { data: post, error: postError } = await writer
      .from('posts')
      .insert({
        ...(clientId ? { id: clientId } : {}),
        user_id: userId,
        page_id: pageId,
        content: body.content?.trim() ?? '',
        privacy,
        hashtags: body.tags || [],
        language: postLanguage && /^[a-z]{2}$/.test(postLanguage) ? postLanguage : null,
        language_tag: postLanguage ? postLanguage.slice(0, 5) : null,
        country_code: postCountry,
        country: postCountry,
        media_urls: (body.media || []).map(item => item.url).filter(Boolean),
        post_style: !hasMedia && (body.content?.trim().length ?? 0) <= QUOTE_MAX_CHARS ? (parsePostStyle(body.style) as Json | null) : null,
        scheduled_at: scheduledAt,
        is_draft: body.saveAsDraft || false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .select()
      .single()

    if (postError) {
      console.error('[Posts Create API] ❌ Post creation error:', postError.message)
      throw createError({
        statusCode: 500,
        statusMessage: 'Failed to create post: ' + postError.message
      })
    }

    console.log('[Posts Create API] ✅ Post created successfully')

    const soundTitleId = hasMedia && typeof body.soundTitleId === 'string' && /^[0-9a-f-]{36}$/i.test(body.soundTitleId) ? body.soundTitleId : null
    if (soundTitleId) {
      const admin = getServiceClient()
      const { data: sound } = await admin.from('media_titles' as never).select('id').eq('id', soundTitleId).eq('kind', 'music').eq('status', 'published').eq('allow_sound_reuse', true).maybeSingle()
      if (sound) {
        await admin.from('posts').update({ sound_title_id: soundTitleId } as never).eq('id', post.id)
        Object.assign(post, { sound_title_id: soundTitleId })
      }
    }

    if (!body.saveAsDraft && !scheduledAt && post.content) {
      const actorName = pageId
        ? (await getServiceClient().from('pages').select('name').eq('id', pageId).maybeSingle()).data?.name
        : (await supabase.from('user').select('username').eq('user_id', userId).maybeSingle()).data?.username
      await notifyMentions({
        text: post.content,
        actorId: userId,
        actorName: actorName ?? 'Someone',
        sourceId: post.id,
        eventType: 'TAG',
        where: 'a post'
      })
    }

    // ============================================================================
    // STEP 7: Return response
    // ============================================================================
    return {
      success: true,
      data: post,
      message: 'Post created successfully'
    }

  } catch (err: any) {
    console.error('[Posts Create API] ❌ Error:', err.message)
    
    if (err.statusCode) {
      throw err
    }

    throw createError({
      statusCode: 500,
      statusMessage: 'An error occurred while creating post',
      data: { details: err.message }
    })
  }
})
