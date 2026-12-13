import { getQuery } from 'h3'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { requireStaff } from '~/server/utils/staff'

/** "Hide my Message button from non-PALs" requests for staff review. */
export default defineEventHandler(async (event) => {
  await requireStaff(event, 'security')
  const status = String(getQuery(event).status ?? 'pending')
  const search = String(getQuery(event).q ?? '').trim().replace(/^@/, '').replace(/[,()]/g, '').replace(/[\\%_]/g, '\\$&')
  const db = getServiceClient()
  let query = db.from('message_privacy_requests' as never)
    .select('user_id, status, reason, review_note, reviewed_at, created_at')
    .order('created_at', { ascending: status === 'pending' }).limit(200)
  if (status !== 'all') query = query.eq('status' as never, status as never)
  // Older requests beyond the newest 200 are reached by searching the username.
  if (search) {
    const { data: matches } = await db.from('user').select('user_id').ilike('username', `${search}%`).limit(50)
    const matchIds = (matches ?? []).map(m => m.user_id)
    if (!matchIds.length) return { requests: [] }
    query = query.in('user_id' as never, matchIds as never)
  }
  const { data, error } = await query
  if (error) throw createError({ statusCode: 500, statusMessage: 'Could not load requests' })
  const rows = (data ?? []) as unknown as Array<{ user_id: string } & Record<string, unknown>>
  const ids = [...new Set(rows.map(r => r.user_id))]
  const { data: people } = ids.length
    ? await db.from('user').select('user_id, username, display_name, avatar_url').in('user_id', ids)
    : { data: [] }
  const byId = new Map((people ?? []).map(p => [p.user_id, p]))
  return { requests: rows.map(r => ({ ...r, user: byId.get(r.user_id) ?? null })) }
})
