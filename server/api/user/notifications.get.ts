import { getServiceClient } from '~/server/utils/supabase-admin'
import { resolveActor } from '~/server/utils/actor'
import { requireAuth } from '~/server/gateway/auth/auth-bouncer'
import { privacyGate } from '~/server/utils/privacy-visibility'
import type { Database } from '~/types/database.types'

type NotificationRow = Database['public']['Tables']['notifications']['Row']

interface Notifier { user_id: string, username: string | null, display_name: string | null, avatar_url: string | null }

interface NotificationsResponse {
  success: boolean
  data: (NotificationRow & { notifier: Notifier | null })[]
  unread: number
  gifts: number
}

export default defineEventHandler(async (event): Promise<NotificationsResponse> => {
  const user = await requireAuth(event)
  const query = getQuery(event)
  const limit = Math.min(100, Math.max(1, Number.parseInt(String(query.limit ?? '20'), 10) || 20))

  const supabase = getServiceClient()
  const actor = await resolveActor(event)
  const pageId = actor.type === 'PAGE' ? actor.id : null

  let list = supabase
    .from('notifications')
    .select('*')
    .eq(pageId ? 'recipient_page_id' : 'recipient_id', pageId ?? user.id)
    .filter('recipient_page_id', pageId ? 'not.is' : 'is', 'null')
  if (query.type === 'GIFT_RECEIVED') list = list.eq('event_type', 'GIFT_RECEIVED')
  if (query.unread === '1') list = list.eq('is_read', false)
  const { data, error } = await list.order('created_at', { ascending: false }).limit(limit)

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  // Who did it: name and photo, so alerts read "Ada sent you a PAL request" instead of a bare message.
  const notifierIds = [...new Set((data ?? []).map(n => n.notifier_id).filter((id): id is string => Boolean(id)))]
  const [{ data: people }, canSee] = await Promise.all([
    notifierIds.length
      ? supabase.from('user').select('user_id, username, display_name, avatar_url').in('user_id', notifierIds)
      : Promise.resolve({ data: [] as Notifier[] }),
    privacyGate(supabase, user.id, notifierIds)
  ])
  // Same profile-photo visibility as the profile page.
  const byId = new Map((people ?? []).map(p => [p.user_id, { ...p, avatar_url: canSee(p.user_id, 'profilePhoto') ? p.avatar_url : null } as Notifier]))

  const [{ count }, { count: gifts }] = await Promise.all([
    supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq(pageId ? 'recipient_page_id' : 'recipient_id', pageId ?? user.id)
      .filter('recipient_page_id', pageId ? 'not.is' : 'is', 'null')
      .eq('is_read', false)
      // Gifts have their own wallet badge and stay unread until opened there.
      .neq('event_type', 'GIFT_RECEIVED'),
    supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq(pageId ? 'recipient_page_id' : 'recipient_id', pageId ?? user.id)
      .filter('recipient_page_id', pageId ? 'not.is' : 'is', 'null')
      .eq('event_type', 'GIFT_RECEIVED')
      .eq('is_read', false)
  ])

  return {
    success: true,
    data: (data ?? []).map(n => ({ ...n, notifier: n.notifier_id ? byId.get(n.notifier_id) ?? null : null })),
    unread: count ?? 0,
    gifts: gifts ?? 0
  }
})
