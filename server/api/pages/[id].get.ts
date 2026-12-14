import { getOptionalUser } from '~/server/utils/auth'
import { getPageRole, resolveActor } from '~/server/utils/actor'
import { countPageEdges } from '~/server/utils/page-follow-edges'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { loadPage } from '~/server/utils/pages'

export default defineEventHandler(async (event) => {
  const page = await loadPage(getRouterParam(event, 'id') ?? '')
  const viewer = await getOptionalUser(event)
  const ownerQuery = getServiceClient().from('user').select('user_id, username, display_name, full_name, avatar_url, is_verified, verified_type').eq('user_id', page.created_by_user_id).maybeSingle()
  let viewerRole = null
  let isFollowing = false
  if (viewer) {
    const [role, { data: follow }] = await Promise.all([
      getPageRole(page.id, viewer.id),
      getServiceClient().from('page_follows').select('page_id').eq('page_id', page.id).eq('user_id', viewer.id).maybeSingle()
    ])
    viewerRole = role
    isFollowing = Boolean(follow)
    const actor = await resolveActor(event).catch(() => null)
    if (actor?.type === 'PAGE') {
      const { data: edge } = await getServiceClient().from('page_follow_edges' as never).select('id')
        .eq('follower_page_id' as never, actor.id as never).eq('target_page_id' as never, page.id as never).maybeSingle()
      isFollowing = Boolean(edge)
    }
  }
  const service = getServiceClient()
  const [{ data: owner }, { count: postsCount }, { count: followersCount }, edges] = await Promise.all([
    ownerQuery,
    service.from('posts').select('id', { count: 'exact', head: true }).eq('page_id', page.id),
    service.from('page_follows').select('page_id', { count: 'exact', head: true }).eq('page_id', page.id),
    countPageEdges(page.id)
  ])
  // The linked personal account is private unless the Page turns it on; Page staff always see it.
  const showOwner = (page as { show_owner?: boolean }).show_owner === true || Boolean(viewerRole)
  return {
    ...page,
    posts_count: postsCount ?? page.posts_count,
    followers_count: (followersCount ?? page.followers_count ?? 0) + edges.pageFollowers,
    following_count: edges.following,
    owner: showOwner ? owner : null,
    created_by_user_id: viewerRole ? page.created_by_user_id : undefined,
    viewer_role: viewerRole,
    is_following: isFollowing
  }
})
