import { getServiceClient } from '~/server/utils/supabase-admin'

type Target = { userId: string, pageId?: undefined } | { pageId: string, userId?: undefined }

/** A Page following a person or another Page; `desired` undefined toggles. Never exposes the Page's owner. */
export const setPageFollow = async (followerPageId: string, actorUserId: string, target: Target, desired?: boolean): Promise<boolean> => {
  const db = getServiceClient()
  const column = target.userId ? 'target_user_id' : 'target_page_id'
  const targetId = (target.userId ?? target.pageId)!
  const { data: existing } = await db.from('page_follow_edges' as never).select('id')
    .eq('follower_page_id' as never, followerPageId as never).eq(column as never, targetId as never).maybeSingle()
  const want = desired ?? !existing
  if (want && !existing) {
    const { error } = await db.from('page_follow_edges' as never)
      .insert({ follower_page_id: followerPageId, [column]: targetId, created_by: actorUserId } as never)
    if (error && error.code !== '23505') throw createError({ statusCode: 500, statusMessage: 'Could not follow' })
    const { data: me } = await db.from('pages').select('name').eq('id', followerPageId).maybeSingle()
    const name = me?.name ?? 'A Page'
    if (target.userId) {
      await db.from('notifications').insert({ recipient_id: target.userId, notifier_id: null, event_type: 'FOLLOW_RECEIVED', source_id: followerPageId, message_text: `${name} (Page) started following you`, is_read: false } as never)
    } else {
      const { data: tp } = await db.from('pages').select('created_by_user_id').eq('id', target.pageId!).maybeSingle()
      if (tp?.created_by_user_id) {
        await db.from('notifications').insert({ recipient_id: tp.created_by_user_id, recipient_page_id: target.pageId, notifier_id: null, event_type: 'PAGE_FOLLOWED', source_id: followerPageId, message_text: `${name} (Page) started following your Page`, is_read: false } as never)
      }
    }
  } else if (!want && existing) {
    await db.from('page_follow_edges' as never).delete().eq('id' as never, (existing as { id: string }).id as never)
  }
  return want
}

export const countPageEdges = async (pageId: string) => {
  const db = getServiceClient()
  const [{ count: followers }, { count: following }] = await Promise.all([
    db.from('page_follow_edges' as never).select('id', { count: 'exact', head: true }).eq('target_page_id' as never, pageId as never),
    db.from('page_follow_edges' as never).select('id', { count: 'exact', head: true }).eq('follower_page_id' as never, pageId as never)
  ])
  return { pageFollowers: followers ?? 0, following: following ?? 0 }
}
