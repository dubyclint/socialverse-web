import { getServiceClient } from '~/server/utils/supabase-admin'
import { loadPage } from '~/server/utils/pages'
import { DIRECTORY_COLUMNS, toDirectoryProfile } from '~/server/utils/social-graph'

/** People and Pages following a Page, newest first. */
export default defineEventHandler(async (event) => {
  const page = await loadPage(getRouterParam(event, 'id') ?? '')
  const service = getServiceClient()
  const { data: follows, error } = await service
    .from('page_follows')
    .select('user_id, created_at')
    .eq('page_id', page.id)
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  const { data: edges } = await service.from('page_follow_edges' as never)
    .select('follower_page_id, created_at').eq('target_page_id' as never, page.id as never)
    .order('created_at' as never, { ascending: false }).limit(200)
  const pageEdges = (edges ?? []) as Array<{ follower_page_id: string, created_at: string }>
  const ids = (follows ?? []).map(row => row.user_id)
  const pageIds = pageEdges.map(e => e.follower_page_id)
  if (!ids.length && !pageIds.length) return { data: [] }
  const [{ data: users, error: usersError }, { data: pages }] = await Promise.all([
    ids.length ? service.from('user').select(DIRECTORY_COLUMNS).in('user_id', ids).eq('is_banned', false) : Promise.resolve({ data: [], error: null }),
    pageIds.length ? service.from('pages').select('id, handle, name, avatar_url').in('id', pageIds) : Promise.resolve({ data: [] })
  ])
  if (usersError) throw createError({ statusCode: 500, statusMessage: usersError.message })
  const byId = new Map((users ?? []).map(row => [row.user_id, toDirectoryProfile(row)]))
  const pageById = new Map(((pages ?? []) as Array<{ id: string, handle: string, name: string, avatar_url: string | null }>)
    .map(p => [p.id, { id: p.id, username: p.handle, name: p.name, avatar_url: p.avatar_url, is_verified: false, verified_type: null, is_page: true }]))
  const rows = [
    ...(follows ?? []).map(f => ({ at: f.created_at as string, item: byId.get(f.user_id) })),
    ...pageEdges.map(e => ({ at: e.created_at, item: pageById.get(e.follower_page_id) }))
  ].filter(r => r.item).sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''))
  return { data: rows.map(r => r.item) }
})
