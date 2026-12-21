<!-- ============================================================================
     FILE: /pages/feed.vue 
     ============================================================================ -->
<template>
  <div class="feed-page">
    <header class="feed-header">
      <div class="header-top">
        <div class="header-left">
          <button @click="toggleSidebar" class="menu-btn" :aria-label="$t('ui.toggle_menu_5209', 'Toggle menu')">
            <Icon name="menu" size="20" />
          </button>
          <NuxtLink to="/feed" class="logo">
            <Logo size="md" text="Viorp" />
          </NuxtLink>
        </div>
        <nav class="header-center">
          <NuxtLink to="/feed" class="nav-icon" :class="{ active: route.path === '/feed' }" :aria-label="$t('ui.feed_ff19', 'Feed')">
            <Icon name="home" size="24" /> <span class="nav-label">{{ $t('ui.feed_ff19', 'Feed') }}</span>
          </NuxtLink>
          <NuxtLink to="/notifications" class="nav-icon" :class="{ active: route.path === '/notifications' }" :aria-label="$t('ui.notifications_753a', 'Notifications')">
            <Icon name="bell" size="24" /> <span class="nav-label">{{ $t('ui.notifications_753a', 'Notifications') }}</span>
            <ClientOnly><span v-if="unreadNotifications > 0" class="count-badge">{{ unreadLabel(unreadNotifications) }}</span></ClientOnly>
          </NuxtLink>
          <NuxtLink to="/chat" class="nav-icon" :class="{ active: route.path === '/chat' }" :aria-label="$t('ui.chat_2ced', 'Chat')">
            <Icon name="message-circle" size="24" /> <span class="nav-label">{{ $t('ui.chat_2ced', 'Chat') }}</span>
            <ClientOnly><span v-if="unreadMessages > 0" class="count-badge">{{ unreadLabel(unreadMessages) }}</span></ClientOnly>
          </NuxtLink>
          <NuxtLink to="/stream" class="nav-icon" :class="{ active: route.path === '/stream' }" :aria-label="$t('ui.live_stream_f571', 'Live Stream')">
            <Icon name="aperture" size="24" /> <span class="nav-label">{{ $t('ui.live_65c8', 'Live') }}</span>
            <span v-if="isLiveStreaming" class="notification-badge live">{{ $t('ui.live_6990', 'LIVE') }}</span>
          </NuxtLink>
          <NuxtLink to="/wallet" class="nav-icon" :class="{ active: route.path === '/wallet' }" :aria-label="$t('ui.wallet_b608', 'Wallet')">
            <Icon name="wallet" size="24" /> <span class="nav-label">{{ $t('ui.wallet_b608', 'Wallet') }}</span>
            <span v-if="unreadGifts > 0" class="gift-dot" :aria-label="$t('ui.new_gifts_2427', 'New gifts')" />
          </NuxtLink>
        </nav>
        <div class="header-right">
          <NuxtLink to="/veep" class="header-search header-veep" :aria-label="$t('ui.veep_a0dc', 'Veep')">
            <Icon name="play" size="22" />
          </NuxtLink>
          <NuxtLink to="/search" class="header-search" :aria-label="$t('ui.search_people_b565', 'Search people')">
            <Icon name="search" size="22" />
          </NuxtLink>
          <NuxtLink to="/pal" class="header-search header-pals" :aria-label="$t('ui.my_pals_41a7', 'My PALs')">
            <Icon name="users" size="22" />
            <ClientOnly><span v-if="pendingPalRequests > 0" class="dot-indicator" :aria-label="$t('ui.new_pal_requests_61e4', 'New PAL requests')"></span></ClientOnly>
          </NuxtLink>
          <ClientOnly><ContextSwitcher v-if="contextStore.managedPages.length" /></ClientOnly>
          <div v-if="!contextStore.managedPages.length" class="user-avatar-wrapper">
            <img :src="userAvatar" :alt="userName" class="user-avatar" @click="goToProfilePage()" :style="{ cursor: currentUser?.id ? 'pointer' : 'default' }" />
            <span class="status-indicator" :class="userStatus"></span>
          </div>
        </div>
      </div>

      <!-- Backdrop Overlay -->
      <Transition name="fade">
        <div v-if="sidebarOpen" class="sidebar-overlay" @click="toggleSidebar"></div>
      </Transition>

      <!-- Redesigned Sidebar Drawer -->
      <aside :class="['sidebar', { open: sidebarOpen }]">
        <!-- Sidebar Header -->
        <div class="sidebar-header">
          <h3 class="sidebar-header-title">{{ $t('ui.menu_57f5', 'Menu') }}</h3>
          <button class="close-btn" @click="toggleSidebar" :aria-label="$t('ui.close_menu_6c9f', 'Close menu')">
            <Icon name="lucide:x" size="20" />
          </button>
        </div>

        <!-- Scrollable Navigation Container -->
        <nav class="sidebar-nav">
          <!-- Profile Card Header Block (if logged in) -->
          <div v-if="currentUser?.id" class="sidebar-user-card">
            <div class="sidebar-user-info">
              <img :src="userAvatar" :alt="userName" class="sidebar-user-avatar" />
              <div class="sidebar-user-details">
                <span class="sidebar-user-name">{{ userName }}</span>
                <span class="sidebar-user-handle">@{{ userUsername || 'user' }}</span>
              </div>
            </div>
            <div class="sidebar-user-actions">
              <button class="sidebar-quick-btn" @click="goToProfilePage(); toggleSidebar()">
                <Icon name="user" size="14" /> {{ $t('ui.profile_ff4f', 'Profile') }}
              </button>
              <NuxtLink to="/ads" class="sidebar-quick-btn outline" @click="toggleSidebar">
                <Icon name="megaphone" size="14" /> {{ $t('ui.ads_manager_57dc', 'Ads Manager') }}
              </NuxtLink>
            </div>
          </div>

          <!-- Section: YOU -->
          <div class="sidebar-group">
            <p class="sidebar-section-title">{{ $t('ui.you_af31', 'YOU') }}</p>
            <div v-if="!currentUser?.id" class="sidebar-item disabled-info" :title="$t('ui.not_authenticated_0c91', 'Not authenticated')">
              <Icon name="user" class="item-icon" size="18" />
              <span class="item-label">{{ $t('ui.profile_ff4f', 'Profile') }}</span>
              <span class="warning-badge">!</span>
            </div>
            <button v-else class="sidebar-item" @click="goToProfilePage(); toggleSidebar()" :title="$t('ui.go_to_your_profile_73f4', 'Go to your profile')">
              <Icon name="user" class="item-icon" size="18" />
              <span class="item-label">{{ $t('ui.profile_ff4f', 'Profile') }}</span>
            </button>
            <NuxtLink to="/notifications" class="sidebar-item" @click="toggleSidebar">
              <Icon name="bell" class="item-icon" size="18" />
              <span class="item-label">{{ $t('ui.notifications_753a', 'Notifications') }}</span>
              <span v-if="unreadNotifications > 0" class="badge">{{ unreadNotifications }}</span>
            </NuxtLink>
            <NuxtLink to="/pal" class="sidebar-item" @click="toggleSidebar">
              <Icon name="users" class="item-icon" size="18" />
              <span class="item-label">{{ $t('ui.my_pals_41a7', 'My PALs') }}</span>
            </NuxtLink>
          </div>

          <!-- Section: SOCIAL -->
          <div class="sidebar-group">
            <p class="sidebar-section-title">{{ $t('ui.social_eb16', 'SOCIAL') }}</p>
            <NuxtLink to="/chat" class="sidebar-item" @click="toggleSidebar">
              <Icon name="message-circle" class="item-icon" size="18" />
              <span class="item-label">{{ $t('ui.chat_2ced', 'Chat') }}</span>
              <span v-if="unreadMessages > 0" class="badge">{{ unreadMessages }}</span>
            </NuxtLink>
            <NuxtLink v-if="isAdmin" to="/universe" class="sidebar-item sub" @click="toggleSidebar">
              <Icon name="globe" class="item-icon" size="16" />
              <span class="item-label">{{ $t('ui.universe_chat_46cb', 'Universe chat') }}</span>
            </NuxtLink>
            <NuxtLink to="/status" class="sidebar-item" @click="toggleSidebar">
              <Icon name="layers" class="item-icon" size="18" />
              <span class="item-label">{{ $t('ui.statuses_e92a', 'Statuses') }}</span>
            </NuxtLink>
            <NuxtLink v-if="isAdmin" to="/match" class="sidebar-item" @click="toggleSidebar">
              <Icon name="heart" class="item-icon" size="18" />
              <span class="item-label">{{ $t('ui.match_0335', 'Match') }}</span>
            </NuxtLink>
          </div>

          <!-- Section: CREATE -->
          <div class="sidebar-group">
            <p class="sidebar-section-title">{{ $t('ui.create_cabc', 'CREATE') }}</p>
            <NuxtLink to="/posts/create" class="sidebar-item" @click="toggleSidebar">
              <Icon name="plus-square" class="item-icon" size="18" />
              <span class="item-label">{{ $t('ui.create_post_a7cb', 'Create post') }}</span>
            </NuxtLink>
            <NuxtLink to="/posts" class="sidebar-item sub" @click="toggleSidebar">
              <Icon name="file-text" class="item-icon" size="16" />
              <span class="item-label">{{ $t('ui.my_posts_dbf3', 'My posts') }}</span>
            </NuxtLink>
            <NuxtLink to="/pages" class="sidebar-item" @click="toggleSidebar">
              <Icon name="flag" class="item-icon" size="18" />
              <span class="item-label">{{ $t('ui.my_pages_df83', 'My Pages') }}</span>
            </NuxtLink>
            <NuxtLink to="/stream" class="sidebar-item" @click="toggleSidebar">
              <Icon name="aperture" class="item-icon" size="18" />
              <span class="item-label">{{ $t('ui.live_streaming_4389', 'Live streaming') }}</span>
            </NuxtLink>
            <NuxtLink to="/stream/broadcast" class="sidebar-item sub" @click="toggleSidebar">
              <Icon name="radio" class="item-icon" size="16" />
              <span class="item-label">{{ $t('ui.go_live_b8d1', 'Go live') }}</span>
            </NuxtLink>
          </div>

          <!-- Section: EARN -->
          <div class="sidebar-group">
            <p class="sidebar-section-title">{{ $t('ui.earn_e5bb', 'EARN') }}</p>
            <NuxtLink to="/wallet" class="sidebar-item" @click="toggleSidebar">
              <Icon name="wallet" class="item-icon" size="18" />
              <span class="item-label">{{ $t('ui.wallet_b608', 'Wallet') }}</span>
            </NuxtLink>
            <NuxtLink to="/monetization" class="sidebar-item" @click="toggleSidebar">
              <Icon name="dollar-sign" class="item-icon" size="18" />
              <span class="item-label">{{ $t('ui.monetization_71b4', 'Monetization') }}</span>
            </NuxtLink>
            <NuxtLink v-if="creator?.studio" :to="`/profile/${creator.userId}?tab=studio`" class="sidebar-item" @click="toggleSidebar">
              <Icon name="bar-chart-2" class="item-icon" size="18" />
              <span class="item-label">{{ $t('ui.creator_studio_90d5', 'Creator Studio') }}</span>
            </NuxtLink>
            <NuxtLink to="/p2p" class="sidebar-item" @click="toggleSidebar">
              <Icon name="trending-up" class="item-icon" size="18" />
              <span class="item-label">{{ $t('ui.p2p_network_8e6b', 'P2P Network') }}</span>
              <span v-if="activeTrades" class="ml-auto min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center">{{ activeTrades }}</span>
            </NuxtLink>
            <NuxtLink v-if="isAdmin" to="/escrow" class="sidebar-item sub" @click="toggleSidebar">
              <Icon name="shield" class="item-icon" size="16" />
              <span class="item-label">{{ $t('ui.escrow_b333', 'Escrow') }}</span>
            </NuxtLink>
            <NuxtLink to="/ads" class="sidebar-item" @click="toggleSidebar">
              <Icon name="megaphone" class="item-icon" size="18" />
              <span class="item-label">{{ $t('ui.ads_manager_57dc', 'Ads Manager') }}</span>
            </NuxtLink>
          </div>

          <!-- Section: HELP & ACCOUNT -->
          <div class="sidebar-group">
            <p class="sidebar-section-title">{{ $t('ui.help_account_3c80', 'HELP & ACCOUNT') }}</p>
            <NuxtLink to="/settings?tab=security" class="sidebar-item" @click="toggleSidebar">
              <Icon name="shield" class="item-icon" size="18" />
              <span class="item-label">{{ $t('ui.security_2fa_6d78', 'Security & 2FA') }}</span>
            </NuxtLink>
            <NuxtLink to="/support" class="sidebar-item" @click="toggleSidebar">
              <Icon name="life-buoy" class="item-icon" size="18" />
              <span class="item-label">{{ $t('ui.support_f32d', 'Support') }}</span>
            </NuxtLink>
            <NuxtLink v-if="isAdmin" to="/support-chat" class="sidebar-item sub" @click="toggleSidebar">
              <Icon name="headphones" class="item-icon" size="16" />
              <span class="item-label">{{ $t('ui.agent_support_2451', 'Agent support') }}</span>
            </NuxtLink>
            <NuxtLink v-if="isStaff" to="/admin" class="sidebar-item staff-item" @click="toggleSidebar">
              <Icon name="shield" class="item-icon" size="18" />
              <span class="item-label">{{ $t('ui.control_dashboard_498b', 'Control dashboard') }}</span>
              <span class="badge staff-role">{{ staff?.role === 'admin' ? 'Admin' : 'Manager' }}</span>
            </NuxtLink>
            <NuxtLink v-if="canStaff('announcements')" to="/admin/announcements" class="sidebar-item sub" @click="toggleSidebar">
              <Icon name="megaphone" class="item-icon" size="16" />
              <span class="item-label">{{ $t('ui.global_announcement_bcb2', 'Global announcement') }}</span>
            </NuxtLink>
            <NuxtLink to="/settings" class="sidebar-item" @click="toggleSidebar">
              <Icon name="settings" class="item-icon" size="18" />
              <span class="item-label">{{ $t('ui.settings_c7f7', 'Settings') }}</span>
            </NuxtLink>
            <NuxtLink to="/terms-and-policy" class="sidebar-item sub" @click="toggleSidebar">
              <Icon name="file-text" class="item-icon" size="16" />
              <span class="item-label">{{ $t('ui.policy_terms_d816', 'Policy & terms') }}</span>
            </NuxtLink>
            <NuxtLink to="/settings/delete-account" class="sidebar-item sub danger" @click="toggleSidebar">
              <Icon name="trash-2" class="item-icon" size="16" />
              <span class="item-label">{{ $t('ui.delete_account_1753', 'Delete account') }}</span>
            </NuxtLink>
          </div>

          <!-- Bottom Logout Button Container -->
          <div class="sidebar-footer">
            <button class="logout-btn" @click="handleLogout">
              <Icon name="log-out" size="18" />
              <span>{{ $t('ui.logout_e43d', 'Logout') }}</span>
            </button>
          </div>
        </nav>
      </aside>
    </header>

    <main class="feed-main-wrapper">
      <ClientOnly>
        <aside class="feed-sidebar-left">
          <div v-if="profileLoading" class="profile-card loading">
            <div class="skeleton-avatar"></div><div class="skeleton-text"></div><div class="skeleton-text short"></div>
          </div>
          <div v-else-if="profileError" class="profile-card error">
            <Icon name="alert-circle" size="32" /><p>{{ $t('ui.failed_to_load_profile_8fc0', 'Failed to load profile') }}</p>
            <button @click="retryProfileLoad" class="btn-retry"><Icon name="refresh-cw" size="14" /> {{ $t('ui.retry_9f5c', 'Retry') }}</button>
          </div>
          <div v-else-if="currentUser?.id" class="profile-card">
            <div class="profile-header">
              <div class="profile-avatar-wrapper">
                <img :src="userAvatar" :alt="userName" class="profile-avatar" @click="goToProfilePage()" :style="{ cursor: 'pointer' }" />
                <span :class="['status-indicator', userStatus]"></span>
              </div>
              <div class="profile-info">
                <h3 class="profile-name">{{ userName }} <VerifiedBadge v-if="isVerified" :type="verifiedType" :size="18" /></h3>
                <p class="profile-username">@{{ userUsername || 'loading...' }}</p>
              </div>
            </div>
            <div class="profile-stats">
              <div class="stat" @click="goToFollowers"><span class="stat-value">{{ userFollowers }}</span><span class="stat-label">{{ $t('ui.followers_78ea', 'Followers') }}</span></div>
              <div class="stat" @click="goToFollowing"><span class="stat-value">{{ userFollowing }}</span><span class="stat-label">{{ $t('ui.following_90ee', 'Following') }}</span></div>
              <div class="stat" @click="goToUserPosts"><span class="stat-value">{{ userPosts }}</span><span class="stat-label">{{ $t('ui.posts_a0ca', 'Posts') }}</span></div>
            </div>
            <div class="profile-actions">
              <button class="btn-edit-profile" @click="goToSettingsProfile"><Icon name="settings" size="16" /> {{ $t('ui.profile_settings_df4b', 'Profile Settings') }}</button>
              <button class="btn-share-profile" @click="shareProfile"><Icon name="share-2" size="16" /></button>
            </div>
            <div class="quick-stats">
              <div class="quick-stat"><span class="label">{{ $t('ui.wallet_balance_3b5c', 'Wallet Balance') }} <button type="button" class="balance-eye" :aria-label="hideBalance ? 'Show balance' : 'Hide balance'" :aria-pressed="hideBalance" @click="toggleHideBalance"><Icon :name="hideBalance ? 'eye-off' : 'eye'" size="14" /></button></span><span class="value">{{ hideBalance ? '•••• PEW' : walletBalance }}</span></div>
              <div class="quick-stat"><span class="label">{{ $t('ui.kyc_9c23', 'KYC') }}</span><span :class="['value', kycStatus === 'verified' ? 'verified' : 'pending']">{{ kycStatus === 'verified' ? '✓ Verified' : kycStatus === 'pending' ? '⏳ Pending' : 'Not verified' }}</span></div>
            </div>
          </div>
        </aside>
      </ClientOnly>

      <section class="feed-content">
        <div class="feed-tabs">
          <button v-for="tab in feedTabs" :key="tab.id" :class="['feed-tab', { active: activeTab === tab.id }]" @click="activeTab = tab.id; refreshFeed(tab.id)">
            <Icon :name="tab.icon" size="18" /> <span>{{ tab.label }}</span>
          </button>
        </div>

        <!-- LIVE NOW RAIL (STYLING SYNCED WITH STATUS CARDS & TINY GAP) -->
        <ClientOnly>
          <div v-if="activeTab === 'for-you'" class="feed-live-rail-wrapper">
            <LiveRail />
          </div>
        </ClientOnly>

        <!-- STREAMLINED STATUS TRAY -->
        <ClientOnly>
          <div class="status-tray-container">
            <div v-if="statusLoading" class="status-tray-loading"><div class="spinner-mini"></div></div>
            <div v-else class="status-horizontal-scroll">
              <!-- My status: always first, opens my statuses and their interactions -->
              <div v-if="myStatus" class="story-card user-story-card" @click="navigateTo('/my-status')">
                <div class="story-background-wrapper" :style="{ backgroundColor: myStatus.colors?.background || '#1e293b' }">
                  <img v-if="myStatus.media_type === 'image' && myStatus.media_url" :src="myStatus.media_url" class="story-bg-media" />
                  <p v-else-if="myStatus.content" class="story-preview-text">{{ myStatus.content }}</p>
                </div>
                <div class="story-card-overlay">
                  <div class="story-avatar-badge"><img :src="userAvatar" alt="" /></div>
                  <span class="story-author-name">{{ $t('ui.my_status_a09a', 'My status') }}</span>
                </div>
              </div>
              <div v-else class="story-card create-story-card" @click="navigateTo('/status?new=1')">
                <div class="story-cover-image">
                  <img :src="userAvatar" :alt="$t('ui.your_avatar_cddb', 'Your avatar')" />
                </div>
                <div class="create-story-footer">
                  <div class="plus-icon-badge">
                    <Icon name="plus" size="16" />
                  </div>
                  <span class="story-label">{{ $t('ui.create_status_6fe0', 'Create status') }}</span>
                </div>
              </div>

              <template v-for="item in trayItems" :key="item.key">
              <!-- Sponsored status -->
              <div v-if="item.kind === 'ad'" class="story-card user-story-card ad-story-card" @click="openStatusAd(item.ad)">
                <div class="story-background-wrapper" style="background-color:#1e293b">
                  <img v-if="item.ad.media?.[0]?.type === 'image'" :src="item.ad.media[0].url" class="story-bg-media" />
                  <video v-else-if="item.ad.media?.[0]?.type === 'video'" :src="item.ad.media[0].url" class="story-bg-media" muted playsinline />
                  <p v-else class="story-preview-text">{{ item.ad.headline || item.ad.primaryText || item.ad.title }}</p>
                </div>
                <div class="story-card-overlay">
                  <span class="ad-story-label">{{ $t('ui.sponsored_a0a8', 'Sponsored') }}</span>
                  <span class="story-author-name">{{ item.ad.advertiser?.name }}</span>
                </div>
              </div>
              <!-- PAL / matched user status -->
              <div v-else class="story-card user-story-card" :class="{ seen: item.s.all_viewed }" @click="navigateTo(`/status?u=${item.s.author?.id}`)">
                <div class="story-background-wrapper" :style="{ backgroundColor: item.s.colors?.background || '#1e293b' }">
                  <img v-if="item.s.media_type === 'image' && item.s.media_url" :src="item.s.media_url" class="story-bg-media" />
                  <p v-else-if="item.s.content" class="story-preview-text">{{ item.s.content }}</p>
                </div>
                <div class="story-card-overlay">
                  <div class="story-avatar-badge">
                    <img :src="item.s.author?.avatar_url || '/default-avatar.svg'" :alt="item.s.author?.full_name" />
                  </div>
                  <span class="story-author-name">{{ item.s.author?.full_name || item.s.author?.username || 'User' }}</span>
                </div>
              </div>
              </template>
            </div>
          </div>
        </ClientOnly>

        <ClientOnly><PalSuggestionsRail /></ClientOnly>

        <!-- STREAMLINED FACEBOOK-STYLE CREATE POST WIDGET -->
        <ClientOnly>
          <div class="create-post-section">
            <div class="create-post-header">
              <img :src="userAvatar" :alt="userName" class="create-post-avatar" />
              <div class="create-post-input-wrapper" @click="goToCreatePost">
                <span class="placeholder-text">{{ $t('ui.what_s_on_your_mind_a23a', 'What\'s on your mind,') }} {{ userName ? userName.split(' ')[0] : 'there' }}?</span>
              </div>
              <button class="media-quick-btn" @click="goToCreatePost" :title="$t('ui.photo_video_7f11', 'Photo/video')">
                <Icon name="image" size="22" class="text-emerald-400" />
              </button>
            </div>
          </div>
        </ClientOnly>

        <ClientOnly>
          <GlobalAnnouncement inline />
          <EmailVerificationBanner :isVerified="authStore.isEmailVerified" :email="authStore.userEmail" @send-verification="handleVerificationSent" @dismiss="handleBannerDismissed" @verified="handleEmailVerified" />
          <div v-if="postsLoading && posts.length === 0" class="loading-state"><div class="spinner"></div><p>{{ $t('ui.loading_posts_8556', 'Loading posts...') }}</p></div>
          <div v-else-if="feedItems.length > 0" class="posts-list">
            <template v-for="(item, index) in feedItems" :key="item.type === 'post' ? item.post.id : `slot-${index}`">
              <FeedAdSlot v-if="item.type !== 'post'" :item="item" />
              <div v-for="post in postOf(item)" :key="post.id" v-impression="() => trackImpression(post.id)">
                <PostsPostCard
                  :post="post"
                  :viewer-avatar="userAvatar"
                  @pewgift="openGiftModal"
                  @removed="removeFeedPost"
                />
              </div>
            </template>
            <div v-if="hasMorePosts" class="load-more">
              <button v-if="!loadingMore" @click="loadMorePosts" class="btn-load-more">{{ $t('ui.load_more_posts_0ccf', 'Load More Posts') }}</button>
              <div v-else class="loading-more"><div class="spinner-small"></div> <span>{{ $t('ui.loading_b04b', 'Loading...') }}</span></div>
            </div>
          </div>
          <div v-else class="no-posts">
            <Icon name="inbox" size="48" /><h3>{{ $t('ui.no_posts_yet_c1d9', 'No posts yet') }}</h3><p>{{ $t('ui.start_following_people_to_see_th_3b3c', 'Start following people to see their posts!') }}</p>
            <div class="no-posts-actions"><NuxtLink to="/explore" class="btn-explore"><Icon name="compass" size="18" /> {{ $t('ui.explore_people_8ede', 'Explore People') }}</NuxtLink><button @click="goToCreatePost" class="btn-create"><Icon name="plus-square" size="18" /> {{ $t('ui.create_post_5808', 'Create Post') }}</button></div>
          </div>
        </ClientOnly>
      </section>

      <aside class="feed-sidebar-right">
        <div class="search-card">
          <div class="search-wrapper"><Icon name="search" size="18" class="search-icon" /><input v-model="searchQuery" type="text" :placeholder="$t('feed.searchPlaceholder')" class="search-input" @keyup.enter="performSearch" /></div>
        </div>
        <div class="recommendations-card">
          <div class="card-header"><h3 class="card-title">{{ $t('ui.suggested_for_you_d18e', 'Suggested For You') }}</h3><button class="refresh-btn" @click="refreshSuggestedUsers" :title="$t('ui.refresh_56e3', 'Refresh')"><Icon name="refresh-cw" size="16" /></button></div>
          <div v-if="suggestedUsersLoading" class="loading-small"><div class="spinner-small"></div></div>
          <div v-else-if="suggestedUsers.length > 0" class="recommendations-list">
            <div v-for="user in suggestedUsers" :key="user.id" class="recommendation-item">
              <img :src="user.avatar_url || '/default-avatar.svg'" :alt="user.full_name" class="rec-avatar" @click="goToUserProfile(user.username, user.id)" :style="{ cursor: user.id ? 'pointer' : 'default' }" />
              <div class="rec-info"><h4 class="rec-name">{{ user.full_name }}</h4><p class="rec-username">@{{ user.username }}</p></div>
              <button :class="['btn-follow', { following: user.following }]" @click="followUser(user.id)">{{ user.following ? 'Following' : 'Follow' }}</button>
            </div>
          </div>
        </div>
        <div class="trending-card">
          <div class="card-header"><h3 class="card-title">{{ $t('ui.trending_now_1cfe', 'Trending Now') }}</h3><button class="refresh-btn" @click="refreshTrending" :title="$t('ui.refresh_56e3', 'Refresh')"><Icon name="refresh-cw" size="16" /></button></div>
          <div v-if="trendingLoading" class="loading-small"><div class="spinner-small"></div></div>
          <div v-else-if="trendingTopics.length > 0" class="trending-list">
            <NuxtLink v-for="trend in trendingTopics" :key="trend.id" :to="`/explore?tag=${trend.title}`" class="trending-item">
              <div class="trend-info"><p class="trend-category">{{ trend.category }}</p><h4 class="trend-title">{{ trend.title }}</h4><p class="trend-count">{{ trend.count }} {{ $t('ui.posts_87e3', 'posts') }}</p></div>
            </NuxtLink>
          </div>
        </div>
      </aside>
    </main>

    <PewGiftModal 
      v-if="isGiftModalOpen"
      :is-open="isGiftModalOpen" 
      :post="activeGiftPost" 
      @close="isGiftModalOpen = false" 
      @confirm="handleConfirmGift" 
    />

    <ClientOnly>
      <div v-if="activeSelectedStatus" class="status-lightbox-modal" @click.self="closeStatusViewer">
        <div class="lightbox-content" :style="{ backgroundColor: activeSelectedStatus.colors?.background || '#000', color: activeSelectedStatus.colors?.text || '#fff' }">
          <div class="lightbox-top-meta">
            <div class="meta-left"><img :src="activeSelectedStatus.author?.avatar_url || '/default-avatar.svg'" class="lightbox-author-avatar" /><div><h5>{{ activeSelectedStatus.author?.full_name }}</h5><span>@{{ activeSelectedStatus.author?.username }}</span></div></div>
            <button class="lightbox-close-btn" @click="closeStatusViewer"><Icon name="x" size="20" /></button>
          </div>
          <div class="lightbox-main-body">
            <p v-if="activeSelectedStatus.content" class="lightbox-text-content">{{ activeSelectedStatus.content }}</p>
            <div v-if="activeSelectedStatus.media_url" class="lightbox-media-attachment">
              <img v-if="activeSelectedStatus.media_type === 'image'" :src="activeSelectedStatus.media_url" class="lightbox-img" />
              <video v-else-if="activeSelectedStatus.media_type === 'video'" :src="activeSelectedStatus.media_url" controls autoplay class="lightbox-video"></video>
            </div>
          </div>
        </div>
      </div>
    </ClientOnly>
  </div>
</template>
          
<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { useRoute, navigateTo } from '#app';
import { useSocialFeed } from '~/composables/useSocialFeed';
import { useContextStore } from '~/stores/context';
import { useBalanceVisibility } from '~/composables/useBalanceVisibility';
import EmailVerificationBanner from '~/components/EmailVerificationBanner.vue';
import PewGiftModal from '~/components/modals/PewGiftModal.vue';
import LiveRail from '~/components/feed/live-rail.vue';
import FeedAdSlot from '~/components/feed/feed-ad-slot.vue';
import PalSuggestionsRail from '~/components/feed/pal-suggestions-rail.vue';
import GlobalAnnouncement from '~/components/global-announcement.vue';
import VerifiedBadge from '~/components/VerifiedBadge.vue';
import { useStaff } from '~/composables/useStaff';
import { usePublicOrigin } from '~/composables/usePublicOrigin';
const publicOrigin = usePublicOrigin();

const { staff, isStaff, can: canStaff, load: loadStaff } = useStaff();
const creator = ref(null);
onMounted(() => { $fetch('/api/creator/status').then((r) => { creator.value = r; }).catch(() => {}); });
const isAdmin = computed(() => staff.value?.role === 'admin');
const activeTrades = ref(0);
onMounted(() => {
  loadStaff(true);
  $fetch('/api/p2p/active-count').then((r) => { activeTrades.value = r.count; }).catch(() => {});
});

// Top Navigation Configuration with updated Lucide icon mappings
const topNavItems = [
  { id: 'feed', label: 'Feed', icon: 'home', path: '/feed' },
  { id: 'notifications', label: 'Notifications', icon: 'bell', path: '/notifications' },
  { id: 'chat', label: 'Chat', icon: 'message-circle', path: '/chat' },
  { id: 'live', label: 'Live', icon: 'aperture', path: '/stream' },
  { id: 'wallet', label: 'Wallet', icon: 'wallet', path: '/wallet' }
];

// --- Initialize Unified Social Feed ---
const socialFeed = useSocialFeed();
const contextStore = useContextStore();
const { hideBalance, toggleHideBalance } = useBalanceVisibility();
const { 
  posts, postsLoading, hasMorePosts, loadingMore, 
  loadMorePosts, refreshFeed, initPipeline, 
  userName, userAvatar, userUsername, userStatus, walletBalance, isVerified, verifiedType, kycStatus,
  fetchedStatuses, statusLoading, statusAds, triggerStatusViewer, activeSelectedStatus,
  suggestedUsers, suggestedUsersLoading, refreshSuggestedUsers, followUser,
  trendingTopics, trendingLoading, refreshTrending,
  sidebarOpen, toggleSidebar, handleLogout, currentUser, 
  authStore,
  profileLoading, profileError, retryProfileLoad, userFollowers, 
  userFollowing, userPosts, goToFollowers, goToFollowing, 
  goToUserPosts, isLiveStreaming, feedItems, trackImpression, removeFeedPost
} = socialFeed;

const {
  notifications: unreadNotifications,
  chat: unreadMessages,
  palRequests: pendingPalRequests,
  gifts: unreadGifts,
  label: unreadLabel,
  track: trackUnread
} = useUnreadCounts();
trackUnread();

// Ranked feed items include sponsored slots; posts render through this alias.
const postOf = (item) => (item.type === 'post' ? [item.post] : []);

// --- Modal State Management ---
const isGiftModalOpen = ref(false);
const activeGiftPost = ref(null);

const openGiftModal = (post) => {
  activeGiftPost.value = post;
  isGiftModalOpen.value = true;
};

const handleConfirmGift = () => {
  isGiftModalOpen.value = false;
  activeGiftPost.value = null;
};

// --- Local UI State ---
const route = useRoute();
const feedTabs = [
  { id: 'for-you', label: 'For You', icon: 'sparkles' },
  { id: 'following', label: 'Following', icon: 'users' },
  { id: 'trending', label: 'Trending', icon: 'trending-up' },
];
const activeTab = ref('for-you'); 
const searchQuery = ref('');

// --- Navigation & Action Handlers ---
const goToCreatePost = () => navigateTo('/posts/create');
const goToProfilePage = () => navigateTo(contextStore.isPage && contextStore.activeActor?.handle ? `/pages/${contextStore.activeActor.handle}` : '/profile');
const goToUserProfile = (username, id) => id ? navigateTo(`/profile/${username}`) : null;
const goToSettingsProfile = () => navigateTo(contextStore.isPage && contextStore.activeActor?.handle ? `/pages/${contextStore.activeActor.handle}?tab=manage` : '/profile');
const closeStatusViewer = () => activeSelectedStatus.value = null;

// Status tray: My status first, then PAL / matched statuses with sponsored statuses mixed in
// (the first one within the first 4 cards, then one after every 4 statuses).
const myStatus = computed(() => fetchedStatuses.value.find(s => s.is_me) || null);
const trayItems = computed(() => {
  const others = fetchedStatuses.value.filter(s => !s.is_me);
  const ads = statusAds.value || [];
  const out = [];
  let placed = 0;
  let since = 0;
  let gap = 2;
  const pushAd = () => {
    const ad = ads[placed];
    out.push({ kind: 'ad', key: `ad-${ad.id}`, ad });
    placed += 1;
  };
  // A sponsored status after every 2–3 statuses (alternating); each active ad is shown once.
  others.forEach((s) => {
    out.push({ kind: 'status', key: s.id, s });
    since += 1;
    if (placed < ads.length && since >= gap) {
      pushAd();
      since = 0;
      gap = gap === 2 ? 3 : 2;
    }
  });
  if (placed === 0 && ads.length) pushAd();
  return out;
});
const trackedStatusAds = new Set();
const trackStatusAd = (ad, interactionType) =>
  $fetch('/api/ads/track', { method: 'POST', body: { campaignId: ad.id, interactionType, placement: 'status', cta: ad.cta } }).catch(() => {});
watch(trayItems, (items) => {
  items.slice(0, 4).forEach((item) => {
    if (item.kind === 'ad' && !trackedStatusAds.has(item.ad.id)) {
      trackedStatusAds.add(item.ad.id);
      trackStatusAd(item.ad, 'IMPRESSION');
    }
  });
});
const openStatusAd = (ad) => {
  if (ad.conversionLocation === 'CHAT') {
    trackStatusAd(ad, 'MESSAGE');
    return navigateTo(`/chat?user=${ad.advertiserId}`);
  }
  trackStatusAd(ad, 'CLICK');
  if (ad.conversionLocation === 'POST' && ad.postId) return navigateTo(`/posts/${ad.postId}`);
  if (ad.conversionLocation === 'PAGE' && ad.pageHandle) return navigateTo(`/pages/${ad.pageHandle}`);
  if (ad.destinationUrl) return window.open(ad.destinationUrl, '_blank', 'noopener,noreferrer');
  return navigateTo(ad.advertiser?.type === 'PAGE' && ad.pageHandle ? `/pages/${ad.pageHandle}` : `/profile/${ad.advertiserId}`);
};

const performSearch = () => {
  if (searchQuery.value) navigateTo({ path: '/search', query: { q: searchQuery.value } });
};

const shareProfile = () => {
  const url = `${publicOrigin()}/profile/${userUsername.value}`;
  navigator.clipboard.writeText(url);
  alert('Profile link copied!');
};

// --- Legacy Banner/Post Handlers ---
const handleVerificationSent = () => { /* Logic from authStore */ };
const handleBannerDismissed = () => { /* Logic from authStore */ };
const handleEmailVerified = () => { /* Logic from authStore */ };

// --- Lifecycle ---
onMounted(async () => {
  await initPipeline();
});
// A pull-down that keeps the page mounted (e.g. a search is typed) still reloads the feed in place.
const onAppRefresh = (e) => { if (!e.detail?.remount) void Promise.allSettled([refreshFeed(), refreshSuggestedUsers(), refreshTrending()]); };
onMounted(() => window.addEventListener('viorp:refresh', onAppRefresh));
onBeforeUnmount(() => window.removeEventListener('viorp:refresh', onAppRefresh));
</script>

<style scoped>
.balance-eye { display: inline-flex; align-items: center; margin-left: 4px; padding: 2px; color: inherit; opacity: .75; vertical-align: middle; background: none; border: 0; cursor: pointer; }
.balance-eye:hover { opacity: 1; }
/* ============================================================================
   GLOBAL & LAYOUT ARCHITECTURE
   ============================================================================ */
.feed-page { min-height: 100vh; background-color: #0f172a; color: #f8fafc; font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }

.feed-main-wrapper {
  max-width: 1280px; margin: 0 auto; display: grid;
  grid-template-columns: 280px minmax(0, 1fr) 320px;
  gap: 1rem; padding: 0.75rem 0.5rem; align-items: start;
}

/* ============================================================================
   AVATARS
   ============================================================================ */
.user-avatar-wrapper, .profile-avatar-wrapper, .node-avatar-wrapper { position: relative; display: inline-flex; flex: 0 0 auto; }
.user-avatar, .profile-avatar, .node-avatar, .create-post-avatar,
.post-avatar, .rec-avatar, .lightbox-author-avatar, .skeleton-avatar {
  border-radius: 9999px; object-fit: cover; flex: 0 0 auto; background-color: #334155;
}
.user-avatar { width: 2.25rem; height: 2.25rem; }
.profile-avatar { width: 5rem; height: 5rem; border: 2px solid #3b82f6; }
.node-avatar { width: 3.5rem; height: 3.5rem; border: 2px solid #3b82f6; }
.create-post-avatar, .post-avatar, .lightbox-author-avatar { width: 2.5rem; height: 2.5rem; }
.rec-avatar, .skeleton-avatar { width: 2.25rem; height: 2.25rem; }

/* ============================================================================
   HEADER & TOP NAVIGATION
   ============================================================================ */
.feed-header { position: sticky; top: 0; z-index: 50; background-color: #1e293b; border-bottom: 1px solid #334155; }
.header-top { display: flex; align-items: center; justify-content: space-between; height: 3.5rem; max-width: 1280px; margin: 0 auto; padding: 0 0.75rem; }
.header-left, .header-center, .header-right { display: flex; align-items: center; }
.logo { display: flex; align-items: center; gap: 0.5rem; text-decoration: none; color: #f8fafc; font-weight: 600; }
.menu-btn { background: none; border: none; color: #94a3b8; padding: 0.5rem; border-radius: 0.375rem; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; justify-content: center; }
.menu-btn:hover { color: #f8fafc; background-color: #334155; }
.header-search { display: flex; align-items: center; justify-content: center; width: 2.5rem; height: 2.5rem; margin-right: 0.25rem; border-radius: 999px; color: #cbd5e1; }
.header-search:hover { background: rgba(59, 130, 246, 0.12); color: #3b82f6; }
.header-pals { position: relative; }
.dot-indicator { position: absolute; top: 0.4rem; right: 0.4rem; width: 0.6rem; height: 0.6rem; border-radius: 999px; background: #ef4444; box-shadow: 0 0 0 2px #1e293b; pointer-events: none; }
.nav-icon { display: flex; flex-direction: column; align-items: center; padding: 0.35rem 0.75rem; color: #94a3b8; border-radius: 0.5rem; transition: all 0.2s; text-decoration: none; position: relative; }
.count-badge { position: absolute; top: 0.1rem; right: 0.45rem; min-width: 1.15rem; height: 1.15rem; padding: 0 0.3rem; border-radius: 999px; background: #ef4444; color: #fff; font-size: 0.68rem; font-weight: 700; line-height: 1.15rem; text-align: center; box-shadow: 0 0 0 2px #1e293b; pointer-events: none; }
.nav-icon.active { color: #3b82f6; background-color: rgba(59, 130, 246, 0.1); }

/* ============================================================================
   LIVE NOW & STATUS CONTAINERS (TINY MARGIN GAP)
   ============================================================================ */
.feed-live-rail-wrapper {
  margin: 0;
}

:deep(.live-rail-card),
:deep(.live-stream-card) {
  border-radius: 0.75rem !important;
  border: 1px solid #334155 !important;
  background-color: #1e293b !important;
}

.status-tray-container {
  width: 100%;
  overflow: hidden;
  margin: 0;
}

.status-tray-loading {
  display: flex;
  justify-content: center;
  padding: 0.5rem;
}

.status-horizontal-scroll {
  display: flex;
  gap: 0.5rem;
  overflow-x: auto;
  padding: 0.125rem 0;
  scrollbar-width: thin;
  scrollbar-color: #334155 transparent;
}

.status-horizontal-scroll::-webkit-scrollbar {
  height: 4px;
}
.status-horizontal-scroll::-webkit-scrollbar-thumb {
  background: #334155;
  border-radius: 9999px;
}

.story-card {
  position: relative;
  flex: 0 0 100px;
  height: 150px;
  border-radius: 0.75rem;
  overflow: hidden;
  cursor: pointer;
  background-color: #1e293b;
  border: 1px solid #334155;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
  user-select: none;
}

.story-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
}

/* Create Status Card Specifics */
.create-story-card {
  display: flex;
  flex-direction: column;
}

.story-cover-image {
  height: 98px;
  width: 100%;
  overflow: hidden;
  background-color: #0f172a;
}

.story-cover-image img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.3s ease;
}

.create-story-card:hover .story-cover-image img {
  transform: scale(1.05);
}

.create-story-footer {
  height: 52px;
  background-color: #1e293b;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  padding-bottom: 0.375rem;
  position: relative;
}

.plus-icon-badge {
  position: absolute;
  top: -12px;
  width: 24px;
  height: 24px;
  border-radius: 9999px;
  background-color: #3b82f6;
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid #1e293b;
  box-shadow: 0 2px 4px rgba(0,0,0,0.3);
}

.story-label {
  font-size: 0.7rem;
  font-weight: 600;
  color: #f8fafc;
  text-align: center;
}

/* Active User Status Cards */
.ad-story-label {
  align-self: flex-start;
  font-size: 0.6rem;
  font-weight: 700;
  color: #0f172a;
  background: #facc15;
  border-radius: 4px;
  padding: 1px 5px;
}

.story-background-wrapper {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0.375rem;
  overflow: hidden;
}

.story-bg-media {
  width: 100%;
  height: 100%;
  object-fit: cover;
  position: absolute;
  inset: 0;
}

.story-preview-text {
  font-size: 0.7rem;
  font-weight: 600;
  color: #ffffff;
  text-align: center;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
  z-index: 1;
}

.story-card-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(15, 23, 42, 0.3) 0%, rgba(15, 23, 42, 0) 40%, rgba(15, 23, 42, 0.85) 100%);
  padding: 0.375rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  z-index: 2;
}

.story-avatar-badge {
  width: 28px;
  height: 28px;
  border-radius: 9999px;
  padding: 2px;
  background: linear-gradient(135deg, #3b82f6, #ec4899);
  display: flex;
  align-items: center;
  justify-content: center;
}

.story-avatar-badge img {
  width: 100%;
  height: 100%;
  border-radius: 9999px;
  object-fit: cover;
}

.story-author-name {
  font-size: 0.7rem;
  font-weight: 600;
  color: #ffffff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8);
}

/* ============================================================================
   STREAMLINED FACEBOOK-STYLE CREATE POST WIDGET
   ============================================================================ */
.create-post-section {
  background-color: #1e293b;
  border: 1px solid #334155;
  border-radius: 0.75rem;
  padding: 0.625rem 0.75rem;
  display: flex;
  flex-direction: column;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  margin-top: 0.125rem;
}

.create-post-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.create-post-input-wrapper {
  flex: 1;
  background-color: #0f172a;
  border: 1px solid #334155;
  border-radius: 9999px;
  padding: 0.5rem 0.875rem;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  min-width: 0;
}

.create-post-input-wrapper:hover {
  background-color: #1a2638;
  border-color: #475569;
}

.placeholder-text {
  color: #94a3b8;
  font-size: 0.875rem;
  user-select: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.media-quick-btn {
  background: transparent;
  border: none;
  padding: 0.375rem;
  border-radius: 9999px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background-color 0.2s;
  flex-shrink: 0;
}

.media-quick-btn:hover {
  background-color: #334155;
}

.text-emerald-400 { color: #34d399; }

/* ============================================================================
   REDEFINED SIDEBAR MENU DRAWER
   ============================================================================ */
.sidebar-overlay { 
  position: fixed; 
  inset: 0; 
  background-color: rgba(15, 23, 42, 0.75); 
  backdrop-filter: blur(6px); 
  z-index: 999; 
}

.sidebar { 
  position: fixed; 
  top: 0; 
  left: 0; 
  width: 300px; 
  height: 100vh; 
  background-color: #0f172a; 
  border-right: 1px solid #1e293b;
  z-index: 1000; 
  transform: translateX(-100%); 
  transition: transform 0.28s cubic-bezier(0.4, 0, 0.2, 1); 
  display: flex;
  flex-direction: column;
  box-shadow: 10px 0 25px -5px rgba(0, 0, 0, 0.5);
}

.sidebar.open { 
  transform: translateX(0); 
}

.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1rem;
  border-bottom: 1px solid #1e293b;
  background-color: #0f172a;
}

.sidebar-header-title {
  font-size: 1.125rem;
  font-weight: 700;
  color: #f8fafc;
  letter-spacing: -0.01em;
  margin: 0;
}

.close-btn {
  background: #1e293b;
  border: none;
  color: #94a3b8;
  width: 2rem;
  height: 2rem;
  border-radius: 9999px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.2s ease;
}

.close-btn:hover {
  background-color: #334155;
  color: #f8fafc;
}

.sidebar-nav {
  flex: 1;
  overflow-y: auto;
  padding: 0.75rem 0.5rem 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

/* Custom Scrollbar for Drawer */
.sidebar-nav::-webkit-scrollbar {
  width: 4px;
}
.sidebar-nav::-webkit-scrollbar-thumb {
  background: #334155;
  border-radius: 9999px;
}

/* User Quick Card inside Drawer */
.sidebar-user-card {
  background-color: #1e293b;
  border-radius: 0.75rem;
  padding: 0.75rem;
  border: 1px solid rgba(255, 255, 255, 0.05);
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.sidebar-user-info {
  display: flex;
  align-items: center;
  gap: 0.625rem;
}

.sidebar-user-avatar {
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 9999px;
  object-fit: cover;
  border: 1.5px solid #3b82f6;
}

.sidebar-user-details {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.sidebar-user-name {
  font-size: 0.85rem;
  font-weight: 600;
  color: #f8fafc;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sidebar-user-handle {
  font-size: 0.7rem;
  color: #94a3b8;
}

.sidebar-user-actions {
  display: flex;
  gap: 0.5rem;
}

.sidebar-quick-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  background-color: #3b82f6;
  color: #ffffff;
  border: none;
  padding: 0.35rem 0.5rem;
  border-radius: 0.375rem;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  text-decoration: none;
  transition: background-color 0.2s;
}

.sidebar-quick-btn:hover {
  background-color: #2563eb;
}

.sidebar-quick-btn.outline {
  background-color: transparent;
  border: 1px solid #334155;
  color: #cbd5e1;
}

.sidebar-quick-btn.outline:hover {
  background-color: #334155;
  color: #f8fafc;
}

/* Grouping & Items */
.sidebar-group {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.sidebar-section-title {
  font-size: 0.65rem;
  font-weight: 700;
  color: #64748b;
  letter-spacing: 0.08em;
  padding: 0.2rem 0.5rem;
  margin: 0;
  text-transform: uppercase;
}

.sidebar-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.625rem;
  color: #cbd5e1;
  text-decoration: none;
  border-radius: 0.5rem;
  font-size: 0.85rem;
  font-weight: 500;
  background: transparent;
  border: none;
  width: 100%;
  text-align: left;
  cursor: pointer;
  transition: all 0.15s ease-in-out;
}

.sidebar-item:hover, .sidebar-item.router-link-active {
  background-color: rgba(59, 130, 246, 0.12);
  color: #60a5fa;
}

.staff-item { color: var(--color-primary, #7c3aed); font-weight: 600; }
.badge.staff-role { background: #7c3aed; color: #fff; }
.sidebar-item.sub {
  padding-left: 0.875rem;
  font-size: 0.8rem;
  color: #94a3b8;
}

.sidebar-item.sub:hover {
  color: #f8fafc;
  background-color: #1e293b;
}

.sidebar-item.danger {
  color: #f87171;
}

.sidebar-item.danger:hover {
  background-color: rgba(239, 68, 68, 0.12);
  color: #ef4444;
}

.item-icon {
  flex-shrink: 0;
}

.item-label {
  flex: 1;
}

.sidebar-item .badge {
  min-width: 1.125rem;
  height: 1.125rem;
  padding: 0 0.35rem;
  border-radius: 9999px;
  background: #ef4444;
  color: #fff;
  font-size: 0.68rem;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.warning-badge {
  width: 1.125rem;
  height: 1.125rem;
  border-radius: 9999px;
  background: #f59e0b;
  color: #0f172a;
  font-size: 0.7rem;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-left: auto;
}

/* Footer Section */
.sidebar-footer {
  margin-top: 0.25rem;
  padding-top: 0.75rem;
  border-top: 1px solid #1e293b;
}

.logout-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  width: 100%;
  padding: 0.5rem 0.875rem;
  background-color: rgba(239, 68, 68, 0.1);
  color: #ef4444;
  border: 1px solid rgba(239, 68, 68, 0.2);
  border-radius: 0.5rem;
  font-weight: 600;
  font-size: 0.85rem;
  cursor: pointer;
  transition: all 0.2s ease;
}

.logout-btn:hover {
  background-color: #ef4444;
  color: #ffffff;
}

/* ============================================================================
   COMPONENT CARDS & MAIN FEED
   ============================================================================ */
.feed-sidebar-left { position: sticky; top: 4.5rem; display: flex; flex-direction: column; gap: 0.75rem; }
.profile-card, .recommendations-card, .trending-card {
  background-color: #1e293b; border: 1px solid #334155; border-radius: 0.75rem; padding: 1rem;
}
.profile-card .stat { cursor: pointer; }
.profile-card .stat-value { color: #f1f5f9; }
.profile-card .stat-label { color: #94a3b8; }

.feed-content { display: flex; flex-direction: column; gap: 0.125rem; min-width: 0; }
.post-media-gallery { border-radius: 0.5rem; overflow: hidden; border: 1px solid #334155; background-color: #0f172a; margin-top: 0.5rem; }
.post-image { width: 100%; display: block; object-fit: cover; }

.posts-list { display: flex; flex-direction: column; gap: 0.125rem; }

.post-actions-wrapper {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 0.375rem;
  padding-top: 0.5rem;
  border-top: 1px solid #334155;
}

.pew-gift-btn { color: #f59e0b; }
.pew-gift-btn:hover:not(:disabled) { background-color: rgba(245, 158, 11, 0.1); }

/* Transitions */
.fade-enter-active, .fade-leave-active { transition: opacity 0.2s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

/* ============================================================================
   RESPONSIVE BREAKPOINTS
   ============================================================================ */
@media (max-width: 1200px) {
  .feed-main-wrapper { grid-template-columns: 240px minmax(0, 1fr); }
  .feed-sidebar-right { display: none; }
}

@media (max-width: 768px) {
  .feed-main-wrapper { 
    grid-template-columns: 1fr; 
    padding: 0.25rem 0.25rem calc(4.5rem + env(safe-area-inset-bottom, 0px)); 
    gap: 0.125rem;
  }
  /* Mobile keeps the desktop profile card, laid out as a compact horizontal header. */
  .feed-sidebar-left { position: static; display: flex; gap: 0.125rem; }
  .profile-card {
    display: flex; flex-direction: column; align-items: stretch;
    gap: 0.4rem; padding: 0.5rem 0.65rem; text-align: left; width: 100%;
  }
  .profile-card > * { margin: 0 !important; }
  .profile-card .profile-header { display: flex; flex-direction: row; align-items: center; gap: 0.625rem; padding: 0; min-width: 0; }
  .profile-card .profile-avatar { width: 2.75rem; height: 2.75rem; }
  .profile-card .profile-info { flex: 1 1 0; min-width: 0; text-align: left; }
  .profile-card .profile-name {
    display: flex; align-items: center; gap: 0.25rem; margin: 0; font-size: 0.9rem;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .profile-card .profile-username { margin: 0; font-size: 0.72rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .profile-card .profile-stats {
    display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.25rem;
    padding: 0.375rem 0; border-top: 1px solid #334155; border-bottom: 1px solid #334155;
  }
  .profile-card .stat { display: flex; flex-direction: column; align-items: center; min-width: 0; cursor: pointer; }
  .profile-card .stat-value { font-size: 0.88rem; font-weight: 700; }
  .profile-card .stat-label { font-size: 0.64rem; color: #94a3b8; }
  .profile-card .profile-actions { display: flex; flex-direction: row; gap: 0.375rem; }
  .profile-card .btn-edit-profile { flex: 1 1 auto; min-width: 0; min-height: 0; padding: 0.35rem 0.5rem; font-size: 0.76rem; }
  .profile-card .btn-share-profile { flex: 0 0 auto; min-height: 0; padding: 0.35rem 0.6rem; }
  .profile-card .quick-stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.375rem; padding: 0; }
  .profile-card .quick-stat { min-width: 0; padding: 0.25rem 0.45rem; font-size: 0.7rem; }

  .header-center {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 60;
    justify-content: space-around;
    background-color: #1e293b;
    border-top: 1px solid #334155;
    padding: 0.25rem 0.25rem calc(0.25rem + env(safe-area-inset-bottom, 0px));
  }
  .nav-icon { padding: 0.35rem 0.5rem; flex: 1; }
  .nav-label { font-size: 0.65rem; }

  .story-card {
    flex: 0 0 95px;
    height: 150px;
  }
  .story-cover-image {
    height: 98px;
  }
  .create-story-footer {
    height: 52px;
  }
}
.gift-dot { position: absolute; top: 4px; right: 10px; width: 9px; height: 9px; border-radius: 50%; background: #f59e0b; box-shadow: 0 0 0 2px #0f172a; }
/* Profile card: 1-3px rhythm between rows on every breakpoint. */
.profile-card { display: flex; flex-direction: column; gap: 3px !important; padding: 0.5rem 0.65rem !important; line-height: 1.2; }
.profile-card > * { margin: 0 !important; }
.profile-card .profile-header { gap: 0.5rem; padding: 0 !important; margin: 0 !important; }
.profile-card .profile-name, .profile-card .profile-username { margin: 0 !important; line-height: 1.2; }
.profile-card .profile-stats { padding: 2px 0 !important; margin: 0 !important; gap: 2px !important; }
.profile-card .stat { line-height: 1.15; gap: 0; }
.profile-card .profile-actions { gap: 3px !important; margin: 0 !important; }
.profile-card .quick-stats { gap: 3px !important; padding: 0 !important; margin: 0 !important; }
.profile-card .quick-stat { padding: 2px 6px !important; line-height: 1.2; }
/* Profile card text never overflows: truncate name/handle, label/value pairs stay apart. */
.profile-card .profile-header { display: flex; flex-direction: row; align-items: center; min-width: 0; }
.profile-card .profile-info { flex: 1 1 0; min-width: 0; overflow: hidden; }
.profile-card .profile-name { display: flex; align-items: center; gap: 0.25rem; min-width: 0; overflow: hidden; white-space: nowrap; }
.profile-card .profile-name, .profile-card .profile-username { text-overflow: ellipsis; overflow: hidden; white-space: nowrap; max-width: 100%; }
.profile-card .stat { min-width: 0; overflow: hidden; }
.profile-card .stat-label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.profile-card .quick-stat { display: flex; justify-content: space-between; align-items: center; gap: 0.35rem; min-width: 0; }
.profile-card .quick-stat .label { color: #94a3b8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.profile-card .quick-stat .value { white-space: nowrap; flex-shrink: 0; font-weight: 600; }
@media (max-width: 768px) {
  .profile-card { padding: 0.4rem 0.55rem !important; gap: 4px !important; border-radius: 0.6rem; }
  .profile-card .profile-avatar { width: 2.4rem !important; height: 2.4rem !important; }
  .profile-card .profile-name { font-size: 0.86rem !important; }
  .profile-card .profile-name :deep(svg), .profile-card .profile-name img { flex-shrink: 0; }
  .profile-card .profile-username { font-size: 0.7rem !important; }
  .profile-card .profile-stats { padding: 3px 0 !important; }
  .profile-card .stat-value { font-size: 0.82rem !important; }
  .profile-card .stat-label { font-size: 0.6rem !important; }
  .profile-card .btn-edit-profile, .profile-card .btn-share-profile { padding: 0.28rem 0.5rem !important; font-size: 0.72rem !important; width: auto !important; margin: 0 !important; }
  .profile-card .quick-stat { font-size: 0.66rem !important; background: #0f172a; border-radius: 6px; }
}
</style>
