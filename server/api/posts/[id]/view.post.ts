import { getRouterParam, readBody } from 'h3'
import { serverSupabaseClient } from '#supabase/server'
import { requireUser } from '~/server/utils/auth'
import { loadCreatorRevenueConfig } from '~/server/utils/creator-revenue'
import { enforceRateLimit } from '~/server/utils/rate-limit'
import { getServiceClient } from '~/server/utils/supabase-admin'

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  await enforceRateLimit(event, 'post:view', { limit: 60, windowMs: 60_000 }, user.id)
  const id = getRouterParam(event, 'id') ?? ''
  const body = await readBody<{ sessionId?: string }>(event)
  if (!UUID.test(id) || typeof body?.sessionId !== 'string' || !UUID.test(body.sessionId)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid post or session ID' })
  }
  const client = await serverSupabaseClient(event)
  const { data: visible } = await client.from('posts').select('id').eq('id', id).eq('is_draft', false).is('scheduled_at', null).maybeSingle()
  if (!visible) throw createError({ statusCode: 404, statusMessage: 'Post not found' })
  const [{ data, error }, config] = await Promise.all([
    getServiceClient().rpc('record_post_view' as never, { p_post: id, p_viewer: user.id, p_session: body.sessionId, p_upgrade: false } as never),
    loadCreatorRevenueConfig(),
  ])
  if (error) throw createError({ statusCode: 502, statusMessage: 'Could not record view' })
  if (data === null) throw createError({ statusCode: 404, statusMessage: 'Post not found' })
  return { views: Number(data) + Math.max(0, Math.floor(config.view_padding || 0)) }
})
