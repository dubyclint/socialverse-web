import { createError, getHeader, readBody, type H3Event } from 'h3'
import { serverSupabaseClient } from '#supabase/server'
import { getOptionalUser } from '~/server/utils/auth'
import { enforceRateLimit } from '~/server/utils/rate-limit'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { loadCreatorRevenueConfig } from '~/server/utils/creator-revenue'

const UUID = /^[0-9a-f-]{36}$/i
/** Traffic sources reported by the client; Creator Studio groups views by these. */
export const VIEW_SOURCES = ['feed', 'profile', 'page', 'veep', 'suggested', 'search', 'share', 'other'] as const

/**
 * Counts one view of a post or Veep (deduped per viewer per day in record_post_view).
 * Own content never counts. Returns the public counter (with admin padding).
 */
export const recordContentView = async (event: H3Event, postId: string | undefined, surface: 'post' | 'veep') => {
  if (!postId || !UUID.test(postId)) throw createError({ statusCode: 400, statusMessage: 'Invalid id' })
  const user = await getOptionalUser(event)
  await enforceRateLimit(event, `view:${surface}`, { limit: 300, windowMs: 60_000 }, user?.id)

  const db = getServiceClient()
  const { data: post } = await db.from('posts').select('id, user_id, page_id, views_count, privacy, is_draft, scheduled_at' as never).eq('id', postId).maybeSingle()
  const row = post as unknown as { id: string, user_id: string | null, page_id: string | null, views_count: number | null, privacy: string | null, is_draft: boolean | null, scheduled_at: string | null } | null
  const unpublished = !row || row.is_draft || (row.scheduled_at && new Date(row.scheduled_at).getTime() > Date.now())
  if (unpublished) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  if ((row.privacy ?? 'public') !== 'public') {
    // Non-public posts count only for viewers RLS lets read them.
    if (!user) throw createError({ statusCode: 404, statusMessage: 'Not found' })
    const { data: visible } = await (await serverSupabaseClient(event)).from('posts').select('id').eq('id', postId).maybeSingle()
    if (!visible) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }

  let own = !!user && row.user_id === user.id
  if (!own && user && row.page_id) {
    const { data: page } = await db.from('pages' as never).select('created_by_user_id').eq('id', row.page_id).maybeSingle()
    own = (page as { created_by_user_id?: string } | null)?.created_by_user_id === user.id
  }

  let counted = false
  if (!own) {
    const ua = String(getHeader(event, 'user-agent') || '')
    const device = /android/i.test(ua) ? 'android' : /iphone|ipad|ios/i.test(ua) ? 'ios' : 'web'
    const country = String(getHeader(event, 'cf-ipcountry') || getHeader(event, 'x-vercel-ip-country') || '').slice(0, 2).toUpperCase() || null
    const reported = String((await readBody<{ source?: string }>(event).catch(() => null))?.source ?? '')
    const source = (VIEW_SOURCES as readonly string[]).includes(reported) ? reported : surface === 'veep' ? 'veep' : 'other'
    const { data, error } = await db.rpc('record_post_view' as never, { p_post: postId, p_viewer: user?.id ?? null, p_surface: source, p_device: device, p_country: country } as never)
    if (error) throw createError({ statusCode: 500, statusMessage: 'Could not record view' })
    counted = data === true
  }
  const cfg = await loadCreatorRevenueConfig()
  const pad = Math.max(0, Math.floor(cfg.view_padding || 0))
  return { counted, views: (row.views_count ?? 0) + (counted ? 1 : 0) + pad }
}
