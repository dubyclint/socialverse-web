import type { AdView } from '~/utils/ad-options'
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useSupabaseClient, useSupabaseUser } from '#imports'
import { useUserStore } from '~/stores/user' // Unified store
import { useContextStore } from '~/stores/context'
import { useEngagementSync } from '~/composables/use-engagement-sync'
import type { PerformResult } from '~/composables/use-engagement-sync'
import { usePublicOrigin } from '~/composables/usePublicOrigin'

const PAGE_SIZE = 12

export interface FeedAuthor {
  type?: 'USER' | 'PAGE'
  id: string
  username: string
  full_name: string
  avatar_url: string | null
  verified: boolean
  verified_type?: string | null
}

export interface FeedPost {
  id: string
  /** Viorp music video whose sound this post uses. */
  sound_title_id?: string | null
  content: string
  created_at: string
  media: string[]
  hashtags: string[]
  likes_count: number
  comments_count: number
  shares_count: number
  gifts_count: number
  views_count?: number
  pinned_at?: string | null
  liked_by_me: boolean
  author: FeedAuthor | null
  repost_of: RepostSource | null
}

export interface RepostSource {
  id: string
  content: string
  created_at: string
  media: string[]
  author: FeedAuthor | null
}

export interface PostComment {
  id: string
  postId: string
  parentId: string | null
  content: string
  createdAt: string
  editedAt?: string | null
  /** Saved on this device, waiting for a connection. */
  pending?: boolean
  author: {
    id: string
    username: string
    name: string
    avatar: string | null
    type?: 'USER' | 'PAGE'
    verified?: boolean
    verifiedType?: string | null
  }
}

export interface PostLiker {
  id: string
  username: string
  name: string
  avatar: string | null
  likedAt: string
  type?: 'USER' | 'PAGE'
  verified?: boolean
  verifiedType?: string | null
}

export type SharePlatform = 'twitter' | 'facebook' | 'whatsapp' | 'copy' | 'email'

export interface LikeResult {
  liked: boolean
  likesCount: number
}

export interface FeedStatus {
  id: string
  media_url: string | null
  media_type: 'image' | 'video' | 'text'
  content: string | null
  created_at: string
  author: FeedAuthor | null
  colors?: { background: string | null, text: string | null }
  all_viewed?: boolean
  is_me?: boolean
}

export interface SuggestedUser extends FeedAuthor {
  following: boolean
}

export type FeedTab = 'for-you' | 'following' | 'trending'

export type FeedAd = AdView

export type FeedItem =
  | { type: 'post', post: FeedPost }
  | { type: 'ad', ad: FeedAd }
  | { type: 'external_ad', slotRef: string, provider: string, clientId: string, slotId: string }

export interface TrendingTopic {
  id: string
  title: string
  category: string
  count: number
}

interface UserRow {
  user_id: string
  username: string | null
  display_name: string | null
  full_name: string | null
  avatar_url: string | null
  is_verified: boolean | null
  verified_type?: string | null
}

const toAuthor = (row: UserRow | undefined): FeedAuthor | null => {
  if (!row) return null
  return {
    id: row.user_id,
    username: row.username || 'user',
    full_name: row.full_name || row.display_name || row.username || 'User',
    avatar_url: row.avatar_url,
    verified: row.is_verified === true,
    verified_type: row.verified_type ?? null,
  }
}

export const useSocialFeed = () => {
  const publicOrigin = usePublicOrigin()
  const router = useRouter()
  const tracking = useFeedTracking()
  const engagement = useEngagementSync()
  const userStore = useUserStore()
  const supabase = useSupabaseClient()
  const supabaseUser = useSupabaseUser()

  // UI state
  const sidebarOpen = ref(false)
  const walletBalance = ref('$0.00')

  // Feed state
  const feedItems = ref<FeedItem[]>([])
  const posts = computed<FeedPost[]>(() =>
    feedItems.value.flatMap(item => (item.type === 'post' ? [item.post] : []))
  )
  const postsLoading = ref(false)
  const loadingMore = ref(false)
  const hasMorePosts = ref(false)
  const page = ref(0)
  const activeTab = ref<FeedTab>('for-you')

  // Statuses
  const fetchedStatuses = ref<FeedStatus[]>([])

  // Last good feed/status payload per user, shown instantly on open while the
  // fresh copy loads (stale-while-revalidate). Ads are never cached.
  const cacheKey = (kind: string) => (currentUserId.value ? `viorp-${kind}:${currentUserId.value}` : null)
  const readCache = <T>(key: string | null): T | null => {
    if (!key || typeof localStorage === 'undefined') return null
    try {
      const raw = localStorage.getItem(key)
      return raw ? (JSON.parse(raw) as T) : null
    } catch {
      return null
    }
  }
  const writeCache = (key: string | null, value: unknown) => {
    if (!key || typeof localStorage === 'undefined') return
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch { /* storage full or disabled */ }
  }
  const statusLoading = ref(false)
  const statusAds = ref<FeedAd[]>([])
  const activeSelectedStatus = ref<FeedStatus | null>(null)

  // Right rail
  const suggestedUsers = ref<SuggestedUser[]>([])
  const suggestedUsersLoading = ref(false)
  const trendingTopics = ref<TrendingTopic[]>([])
  const trendingLoading = ref(false)

  // Profile
  const profileLoading = ref(false)
  const profileError = ref<string | null>(null)

  // Counters
  const unreadMessages = ref(0)
  const unreadNotifications = ref(0)
  const isLiveStreaming = ref(false)

  const currentUser = computed(() => userStore.user)
  const currentUserId = computed<string | null>(
    () => supabaseUser.value?.id ?? userStore.user?.id ?? null
  )
  const contextStore = useContextStore()
  const actingPage = computed(() => contextStore.isPage
    ? contextStore.managedPages.find(p => p.id === contextStore.activeActor?.id) ?? null
    : null)
  const userName = computed(
    () => actingPage.value?.name || userStore.profile?.full_name || userStore.profile?.username || 'User'
  )
  const userUsername = computed(() => actingPage.value?.handle || userStore.profile?.username || '')
  const userAvatar = computed(() => (actingPage.value ? actingPage.value.avatar_url : userStore.profile?.avatar_url) || '/default-avatar.svg')
  const userStatus = computed(() => (currentUserId.value ? 'online' : 'offline'))
  const isVerified = computed(() => actingPage.value ? actingPage.value.is_verified === true : userStore.profile?.is_verified === true)
  const kycStatus = computed<string>(() => (userStore.profile as { kyc_status?: string } | null)?.kyc_status ?? 'none')
  const verifiedType = computed(() => actingPage.value ? actingPage.value.verified_type ?? null : userStore.profile?.verified_type ?? null)
  const userFollowers = computed(() => actingPage.value ? actingPage.value.followers_count ?? 0 : userStore.profile?.followers_count ?? 0)
  const userFollowing = computed(() => actingPage.value ? 0 : userStore.profile?.following_count ?? 0)
  const userPosts = computed(() => actingPage.value ? actingPage.value.posts_count ?? 0 : userStore.profile?.posts_count ?? 0)
  const loadPageWallet = async (pageId: string) => {
    const res = await $fetch<{ balance?: number }>(`/api/pages/${pageId}/wallet`).catch(() => null)
    walletBalance.value = `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(res?.balance ?? 0)} PEW`
  }
  watch(actingPage, (page) => { if (page) void loadPageWallet(page.id) })

  const toggleSidebar = () => {
    sidebarOpen.value = !sidebarOpen.value
  }

  const handleLogout = async () => {
    sidebarOpen.value = false
    await userStore.logout()
    router.push('/signin')
  }

  const loadAuthors = async (userIds: string[]): Promise<Map<string, UserRow>> => {
    const authors = new Map<string, UserRow>()
    const ids = Array.from(new Set(userIds.filter(Boolean)))
    if (ids.length === 0) return authors

    const { data, error } = await supabase
      .from('user')
      .select('user_id,username,display_name,full_name,avatar_url,is_verified,verified_type')
      .in('user_id', ids)

    if (error) {
      console.error('[Feed] Author lookup failed', error.message)
      return authors
    }

    for (const row of (data ?? []) as UserRow[]) {
      authors.set(row.user_id, row)
    }
    return authors
  }

  /**
   * Single ranked feed source: in-app ads take their reserved slots, ranked
   * posts fill the rest, and the external network only backfills ad slots the
   * in-app inventory could not.
   */
  const loadFeed = async (targetPage: number): Promise<FeedItem[]> => {
    const response = await $fetch<{
      success: boolean
      data: { items: FeedItem[]; hasMore: boolean }
    }>('/api/feed', {
      query: { page: targetPage, limit: PAGE_SIZE, tab: activeTab.value },
    })

    hasMorePosts.value = response.data?.hasMore ?? false
    return response.data?.items ?? []
  }

  // A cached feed is a snapshot from its last load; counts seen since then on this device are newer.
  const withLatestMetrics = (item: FeedItem): FeedItem => {
    if (item.type !== 'post') return item
    const seen = engagement.readMetrics(item.post.id)
    if (!seen) return item
    // Saved counts already include unsynced actions, which the card adds back on top.
    const pending = engagement.pendingFor(item.post.id)
    return {
      ...item,
      post: {
        ...item.post,
        liked_by_me: seen.liked,
        likes_count: seen.likes,
        comments_count: Math.max(0, seen.comments - pending.comments.length),
        shares_count: Math.max(0, seen.shares - pending.shares)
      }
    }
  }

  const refreshFeed = async (tab: FeedTab = activeTab.value) => {
    const tabChanged = tab !== activeTab.value
    activeTab.value = tab
    const key = cacheKey(`feed:${tab}`)
    const cached = readCache<FeedItem[]>(key)?.map(withLatestMetrics)
    if (cached?.length) feedItems.value = cached
    else if (tabChanged) feedItems.value = []
    postsLoading.value = !feedItems.value.length
    try {
      page.value = 0
      const items = await loadFeed(0)
      feedItems.value = items
      writeCache(key, items.filter(i => i.type === 'post').slice(0, PAGE_SIZE))
    } catch (e) {
      console.error('[Feed] Loading feed failed', e)
      if (!cached?.length) {
        feedItems.value = []
        hasMorePosts.value = false
      }
    } finally {
      postsLoading.value = false
    }
  }

  const loadMorePosts = async () => {
    if (loadingMore.value || !hasMorePosts.value) return
    loadingMore.value = true
    try {
      const next = page.value + 1
      const more = await loadFeed(next)
      const shownAds = new Set(feedItems.value.flatMap(i => (i.type === 'ad' ? [i.ad.id] : [])))
      feedItems.value = [...feedItems.value, ...more.filter(i => i.type !== 'ad' || !shownAds.has(i.ad.id))]
      page.value = next
    } catch (e) {
      console.error('[Feed] Loading more feed items failed', e)
    } finally {
      loadingMore.value = false
    }
  }

  const fetchStatuses = async () => {
    const key = cacheKey('statuses')
    if (!fetchedStatuses.value.length) fetchedStatuses.value = readCache<FeedStatus[]>(key) ?? []
    statusLoading.value = !fetchedStatuses.value.length
    try {
      const res = await $fetch<{ data: Array<{
        author: FeedAuthor
        is_me: boolean
        all_viewed: boolean
        statuses: Array<{ id: string, content: string | null, media_url: string | null, media_type: 'image' | 'video' | 'text', background_color: string | null, text_color: string | null, created_at: string }>
      }> }>('/api/status')
      $fetch<{ ads?: FeedAd[] }>('/api/ads/placement', { query: { placement: 'status', limit: 10 } })
        .then((r) => { statusAds.value = r.ads ?? [] })
        .catch(() => { statusAds.value = [] })
      fetchedStatuses.value = (res.data ?? []).map((group) => {
        const latest = group.statuses[group.statuses.length - 1]!
        return {
          id: latest.id,
          media_url: latest.media_url,
          media_type: latest.media_type,
          content: latest.content,
          created_at: latest.created_at,
          author: group.author,
          colors: { background: latest.background_color, text: latest.text_color },
          all_viewed: group.all_viewed,
          is_me: group.is_me,
        }
      })
      writeCache(key, fetchedStatuses.value)
    } catch (e) {
      console.error('[Feed] Loading statuses failed', e)
      if (!readCache<FeedStatus[]>(key)?.length) fetchedStatuses.value = []
    } finally {
      statusLoading.value = false
    }
  }

  const triggerStatusViewer = (status: FeedStatus) => {
    activeSelectedStatus.value = status
  }

  const refreshSuggestedUsers = async () => {
    suggestedUsersLoading.value = true
    try {
      // Server-ranked: contacts, followers, mutual PALs, shared interests, then country.
      const res = await $fetch<{ suggestions?: Array<{ id: string, username: string | null, name: string, avatar_url: string | null, is_verified?: boolean, verified_type?: string | null }> }>('/api/pals/suggestions', { query: { limit: 6 } })
      const rows = (res.suggestions ?? []).map(s => ({
        user_id: s.id, username: s.username, display_name: s.name, full_name: s.name,
        avatar_url: s.avatar_url, is_verified: s.is_verified ?? false, verified_type: s.verified_type ?? null
      })) as UserRow[]

      let followingIds = new Set<string>()
      if (currentUserId.value && rows.length > 0) {
        const { data: follows } = await supabase
          .from('follows')
          .select('following_id')
          .eq('follower_id', currentUserId.value)
          .in('following_id', rows.map((row) => row.user_id))

        followingIds = new Set(
          ((follows ?? []) as { following_id: string }[]).map((f) => f.following_id)
        )
      }

      suggestedUsers.value = rows.flatMap((row) => {
        const author = toAuthor(row)
        return author ? [{ ...author, following: followingIds.has(row.user_id) }] : []
      })
    } catch (e) {
      console.error('[Feed] Loading suggested users failed', e)
      suggestedUsers.value = []
    } finally {
      suggestedUsersLoading.value = false
    }
  }

  const followUser = async (userId: string) => {
    if (!currentUserId.value) return

    const target = suggestedUsers.value.find((u) => u.id === userId)
    if (!target) return

    try {
      if (target.following) {
        await supabase
          .from('follows')
          .delete()
          .eq('follower_id', currentUserId.value)
          .eq('following_id', userId)
      } else {
        await supabase
          .from('follows')
          .insert({ follower_id: currentUserId.value, following_id: userId })
      }
      target.following = !target.following
    } catch (e) {
      console.error('[Feed] Follow toggle failed', e)
    }
  }

  const refreshTrending = async () => {
    trendingLoading.value = true
    try {
      const { data, error } = await supabase
        .from('trending_hashtags')
        .select('id,hashtag,count')
        .order('count', { ascending: false })
        .limit(6)

      if (error) throw new Error(error.message)

      trendingTopics.value = ((data ?? []) as { id: string; hashtag: string; count: number | null }[]).map(
        (row) => ({
          id: row.id,
          title: row.hashtag,
          category: 'Trending',
          count: row.count ?? 0,
        })
      )
    } catch (e) {
      console.error('[Feed] Loading trending failed', e)
      trendingTopics.value = []
    } finally {
      trendingLoading.value = false
    }
  }

  const refreshCounters = async () => {
    if (!currentUserId.value) return

    try {
      const { count } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('recipient_id', currentUserId.value)
        .eq('is_read', false)

      unreadNotifications.value = count ?? 0
    } catch (e) {
      console.error('[Feed] Notification count failed', e)
    }

    try {
      const unread = await $fetch<{ total: number }>('/api/chat/unread')
      unreadMessages.value = unread.total
    } catch (e) {
      console.error('[Feed] Chat unread count failed', e)
    }

    try {
      const { data: liveStreams } = await supabase
        .from('streams')
        .select('id')
        .eq('creator_id', currentUserId.value)
        .eq('broadcast_status', 'LIVE')
        .limit(1)

      isLiveStreaming.value = ((liveStreams ?? []) as { id: string }[]).length > 0
    } catch (e) {
      console.error('[Feed] Live stream lookup failed', e)
    }
  }

  let profileRetryTimer: ReturnType<typeof setTimeout> | null = null
  const fetchProfileData = async (attempt = 0): Promise<void> => {
    if (profileRetryTimer) { clearTimeout(profileRetryTimer); profileRetryTimer = null }
    profileLoading.value = !userStore.profile
    profileError.value = null
    try {
      try {
        await userStore.refreshProfile()
      } catch (e) {
        // Weak network / timeout: keep the profile already on screen and retry quietly
        // (2s, 5s, 10s, then whenever the device comes back online).
        if (attempt < 3) {
          profileRetryTimer = setTimeout(() => { void fetchProfileData(attempt + 1) }, [2_000, 5_000, 10_000][attempt])
        } else if (import.meta.client) {
          window.addEventListener('online', () => { void fetchProfileData() }, { once: true })
        }
        if (userStore.profile) console.warn('[Feed] Profile refresh failed, keeping cached profile', e)
        else if (attempt >= 3) throw e
        return
      }

      if (actingPage.value) await loadPageWallet(actingPage.value.id)
      else if (currentUserId.value) {
        const { data: wallet } = await supabase
          .from('wallets')
          .select('balance,currency')
          .eq('user_id', currentUserId.value)
          .maybeSingle()

        const row = wallet as { balance: number | null; currency: string | null } | null
        walletBalance.value = new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: row?.currency || 'USD',
        }).format(row?.balance ?? 0)
      }
    } catch (e) {
      console.error('[Feed] Profile sync failed', e)
      if (!userStore.profile) profileError.value = 'Could not load your profile. Check your connection and tap Retry.'
    } finally {
      profileLoading.value = false
    }
  }

  const retryProfileLoad = async () => {
    await fetchProfileData()
  }

  const initPipeline = async () => {
    if (!userStore.isAuthenticated) {
      router.push('/signin')
      return
    }

    await Promise.allSettled([
      fetchProfileData(),
      refreshFeed(),
      fetchStatuses(),
      refreshSuggestedUsers(),
      refreshTrending(),
      refreshCounters(),
    ])
  }

  /**
   * Sets the like to an explicit state so retries are idempotent; failures that
   * look like connectivity are queued for replay instead of dropped.
   */
  const likePost = async (postId: string, liked: boolean): Promise<PerformResult<LikeResult>> => {
    if (!currentUserId.value) return { status: 'failed', message: 'Sign in to like posts' }
    tracking.track(postId, 'like')

    const result = await engagement.perform<{ success: boolean, data: LikeResult }>({ kind: 'like', postId, liked })
    const post = posts.value.find(p => p.id === postId)
    if (result.status === 'synced') {
      if (post) {
        post.liked_by_me = result.data.data.liked
        post.likes_count = result.data.data.likesCount
      }
      return { status: 'synced', data: result.data.data }
    }
    return result
  }

  const commentPost = (postId: string) => {
    tracking.track(postId, 'comment')
    router.push(`/posts/${postId}`)
  }

  const fetchComments = async (postId: string): Promise<PostComment[]> => {
    const response = await $fetch<{ success: boolean, data: PostComment[] }>(
      `/api/posts/${postId}/comments`
    )
    return response.data ?? []
  }

  const addComment = async (
    postId: string,
    content: string,
    parentId: string | null,
    clientId: string
  ): Promise<PerformResult<{ comment: PostComment, commentsCount: number }>> => {
    const result = await engagement.perform<{ success: boolean, data: PostComment, commentsCount: number }>({
      kind: 'comment',
      postId,
      clientId,
      content,
      parentId,
      createdAt: new Date().toISOString()
    })
    tracking.track(postId, 'comment')
    if (result.status !== 'synced') return result

    const post = posts.value.find(p => p.id === postId)
    if (post) post.comments_count = result.data.commentsCount
    return { status: 'synced', data: { comment: result.data.data, commentsCount: result.data.commentsCount } }
  }

  const editComment = async (postId: string, commentId: string, content: string) => {
    const response = await $fetch<{ success: boolean, data: { id: string, content: string, editedAt: string | null } }>(
      `/api/posts/${postId}/comments/${commentId}`,
      { method: 'PATCH', body: { content } }
    )
    return response.data
  }

  const deleteComment = async (postId: string, commentId: string) => {
    const response = await $fetch<{ success: boolean, data: { commentsCount: number } }>(
      `/api/posts/${postId}/comments/${commentId}`,
      { method: 'DELETE' }
    )
    const post = posts.value.find(p => p.id === postId)
    if (post) post.comments_count = response.data.commentsCount
    return response.data.commentsCount
  }

  const fetchLikers = async (postId: string): Promise<PostLiker[]> => {
    const response = await $fetch<{ success: boolean, data: PostLiker[] }>(
      `/api/posts/${postId}/likes`
    )
    return response.data ?? []
  }

  /** Records a share and returns the link; offline shares are queued and still return a link. */
  const sharePost = async (postId: string, platform: SharePlatform): Promise<{ url: string, queued: boolean } | null> => {
    tracking.track(postId, 'share')
    if (platform !== 'copy') {
      try {
        const response = await $fetch<{ success: boolean, data: { shareUrl: string, sharesCount: number } }>(
          `/api/posts/${postId}/share`,
          { method: 'POST', body: { platform } }
        )
        const post = posts.value.find(p => p.id === postId)
        if (post) post.shares_count = response.data.sharesCount
        return { url: response.data.shareUrl, queued: false }
      } catch (e) {
        console.error('[Feed] Share failed', e)
        return null
      }
    }

    const result = await engagement.perform<{ success: boolean, data: { shareUrl: string, sharesCount: number } }>({
      kind: 'share',
      postId,
      shareId: crypto.randomUUID()
    })
    if (result.status === 'failed') return null
    if (result.status === 'queued') {
      return { url: `${publicOrigin()}/posts/${postId}`, queued: true }
    }
    const post = posts.value.find(p => p.id === postId)
    if (post) post.shares_count = result.data.data.sharesCount
    return { url: result.data.data.shareUrl, queued: false }
  }

  const deletePost = async (postId: string): Promise<boolean> => {
    try {
      await $fetch(`/api/posts/${postId}/delete`, { method: 'POST' })
      feedItems.value = feedItems.value.filter(
        item => item.type !== 'post' || item.post.id !== postId
      )
      return true
    } catch (e) {
      console.error('[Feed] Delete failed', e)
      return false
    }
  }

  // Each caller gets its own feed state, so a card that deletes a post tells the
  // page holding the list to drop it.
  const removeFeedPost = (postId: string): void => {
    feedItems.value = feedItems.value.filter(
      item => item.type !== 'post' || item.post.id !== postId
    )
  }

  const updatePost = async (
    postId: string,
    updates: { content?: string, media?: string[] }
  ): Promise<boolean> => {
    try {
      await $fetch(`/api/posts/${postId}/update`, { method: 'POST', body: updates })
      const post = posts.value.find(p => p.id === postId)
      if (post) {
        if (updates.content !== undefined) post.content = updates.content
        if (updates.media !== undefined) post.media = updates.media
      }
      return true
    } catch (e) {
      console.error('[Feed] Update failed', e)
      return false
    }
  }

  const repostPost = async (postId: string, comment?: string): Promise<boolean> => {
    try {
      await $fetch(`/api/posts/${postId}/repost`, {
        method: 'POST',
        body: { comment: comment ?? '' }
      })
      tracking.track(postId, 'share')
      await refreshFeed(activeTab.value)
      return true
    } catch (e) {
      console.error('[Feed] Repost failed', e)
      return false
    }
  }

  /** Gift value is server-controlled; the client only names the catalog gift. */
  const sendPewGift = async (postId: string, giftTypeId: string, quantity = 1): Promise<boolean> => {
    const post = posts.value.find((p) => p.id === postId)
    if (!currentUserId.value || !post?.author) return false

    try {
      tracking.track(postId, 'share')
      await $fetch('/api/pewgift/send-to-posts', {
        method: 'POST',
        body: {
          postId,
          recipientId: post.author.id,
          giftTypeId,
          quantity,
          targetType: 'post',
        },
      })
      return true
    } catch (e) {
      console.error('[Feed] Gift failed', e)
      return false
    }
  }

  const goToFollowers = () => actingPage.value ? router.push(`/pages/${actingPage.value.handle}`) :
    router.push(userUsername.value ? { path: `/profile/${userUsername.value}`, query: { list: 'followers' } } : '/profile')
  const goToFollowing = () => actingPage.value ? router.push(`/pages/${actingPage.value.handle}`) :
    router.push(userUsername.value ? { path: `/profile/${userUsername.value}`, query: { list: 'following' } } : '/profile')
  const goToUserPosts = () => actingPage.value ? router.push(`/pages/${actingPage.value.handle}`) :
    router.push(userUsername.value ? `/profile/${userUsername.value}` : '/profile')

  return {
    kycStatus,
    // posts
    posts,
    currentUserId,
    feedItems,
    trackImpression: tracking.trackImpression,
    trackInteraction: tracking.track,
    postsLoading,
    hasMorePosts,
    loadingMore,
    loadMorePosts,
    refreshFeed,
    initPipeline,

    // identity
    currentUser,
    userName,
    userAvatar,
    userUsername,
    userStatus,
    walletBalance,
    isVerified,
    verifiedType,
    authStore: userStore,

    // statuses
    fetchedStatuses,
    statusLoading,
    statusAds,
    triggerStatusViewer,
    activeSelectedStatus,

    // discovery
    suggestedUsers,
    suggestedUsersLoading,
    refreshSuggestedUsers,
    followUser,
    trendingTopics,
    trendingLoading,
    refreshTrending,

    // shell
    sidebarOpen,
    toggleSidebar,
    handleLogout,
    unreadMessages,
    unreadNotifications,
    isLiveStreaming,

    // profile
    profileLoading,
    profileError,
    retryProfileLoad,
    userFollowers,
    userFollowing,
    userPosts,
    goToFollowers,
    goToFollowing,
    goToUserPosts,

    // interactions
    likePost,
    commentPost,
    fetchComments,
    editComment,
    deleteComment,
    addComment,
    fetchLikers,
    sharePost,
    deletePost,
    removeFeedPost,
    updatePost,
    repostPost,
    sendPewGift,
  }
}
