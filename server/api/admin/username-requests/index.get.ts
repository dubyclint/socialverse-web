import { getQuery } from 'h3'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { requireStaff } from '~/server/utils/staff'

/** Username change requests waiting for (or past) staff review. */
export default defineEventHandler(async (event) => {
  await requireStaff(event, 'security')
  const status = String(getQuery(event).status ?? 'pending')
  const db = getServiceClient()
  let query = db.from('username_change_requests' as never)
    .select('id, user_id, old_username, new_username, status, review_note, reviewed_at, created_at')
    .order('created_at', { ascending: status === 'pending' })
    .limit(200)
  if (status !== 'all') query = query.eq('status', status)
  const { data, error } = await query
  if (error) throw createError({ statusCode: 500, statusMessage: 'Could not load username requests' })
  const rows = (data ?? []) as Array<{ user_id: string } & Record<string, unknown>>

  const ids = [...new Set(rows.map(r => r.user_id))]
  const { data: people } = ids.length
    ? await db.from('user').select('user_id, display_name, avatar_url, username_changed_at, created_at').in('user_id', ids)
    : { data: [] }
  const byId = new Map((people ?? []).map(p => [p.user_id, p]))
  return { requests: rows.map(r => ({ ...r, user: byId.get(r.user_id) ?? null })) }
})
