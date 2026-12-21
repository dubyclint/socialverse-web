<!-- FILE: /pages/notifications.vue - FIXED FOR SSR HYDRATION -->
<!-- ============================================================================
     NOTIFICATIONS PAGE - FIXED: All user-specific notifications wrapped
     ✅ FIXED: Notifications list wrapped
     ✅ FIXED: User-specific data wrapped
     ============================================================================ -->

<template>
  <div class="notifications-page">
    <div class="page-header">
      <h3>{{ $t('ui.your_notifications_3f60', 'Your Notifications') }}</h3>
    </div>

    <!-- ✅ FIXED: Wrap entire notifications content in ClientOnly -->
    <ClientOnly>
      <div class="notifications-container">
        <template v-if="notifications.length">
          <section v-for="group in grouped" :key="group.title">
            <h4 class="notification-group">{{ group.title }}</h4>
            <ul class="notifications-list">
              <li v-for="note in group.items" :key="note.id" class="notification-item" :class="{ unread: !note.is_read }">
                <NuxtLink :to="linkFor(note)" class="notification-link">
                  <span class="notification-avatar">
                    <img v-if="note.notifier?.avatar_url" :src="note.notifier.avatar_url" alt="" loading="lazy">
                    <span v-else class="notification-icon"><Icon :name="metaFor(note).icon" size="18" /></span>
                    <span v-if="note.notifier" class="notification-badge"><Icon :name="metaFor(note).icon" size="11" /></span>
                  </span>
                  <div class="notification-content">
                    <p class="notification-message">
                      <strong v-if="note.notifier" class="notification-name">{{ nameOf(note) }}</strong>
                      <strong v-else class="notification-type">{{ metaFor(note).label }}</strong>
                      {{ note.message_text }}
                    </p>
                    <small class="notification-time">{{ formatTime(note.created_at) }}</small>
                  </div>
                </NuxtLink>
                <div v-if="note.event_type === 'PAL_REQUEST' && note.notifier_id && palState[note.notifier_id]" class="notification-actions">
                  <template v-if="palState[note.notifier_id] === 'pending'">
                    <button type="button" class="n-btn primary" @click="respondPal(note.notifier_id, 'accept')">{{ $t('ui.accept_bb54', 'Accept') }}</button>
                    <button type="button" class="n-btn" @click="respondPal(note.notifier_id, 'decline')">{{ $t('ui.decline_b59c', 'Decline') }}</button>
                  </template>
                  <span v-else class="n-done">{{ palState[note.notifier_id] === 'accept' ? 'You are now PALs' : 'Request declined' }}</span>
                </div>
              </li>
            </ul>
          </section>
        </template>
        <div v-else class="empty-state">
          <Icon name="bell-off" size="48" />
          <p>{{ $t('ui.no_notifications_yet_5537', 'No notifications yet.') }}</p>
        </div>
      </div>

      <!-- Fallback for SSR -->
      <template #fallback>
        <div class="notifications-loading">
          <div class="spinner"></div>
          <p>{{ $t('ui.loading_notifications_f5e6', 'Loading notifications...') }}</p>
        </div>
      </template>
    </ClientOnly>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'

definePageMeta({
  middleware: ['auth', 'profile-completion', 'language-check'],
  layout: 'default'
})

// SEO
useHead({
  title: 'Notifications - Viorp',
  meta: [
    { name: 'description', content: 'View your notifications and updates' }
  ]
})

interface NotificationItem {
  id: string
  event_type: string
  notifier_id?: string | null
  source_id?: string | null
  message_text: string | null
  is_read: boolean | null
  created_at: string
  notifier?: { user_id: string, username: string | null, display_name: string | null, avatar_url: string | null } | null
}

const notifications = ref<NotificationItem[]>([])
const { markNotificationsRead, refresh: refreshCounts } = useUnreadCounts()

const nameOf = (note: NotificationItem) => note.notifier?.display_name || note.notifier?.username || 'Someone'

// Facebook-style sections.
const grouped = computed(() => {
  const startOfToday = new Date().setHours(0, 0, 0, 0)
  const weekAgo = startOfToday - 6 * 86_400_000
  const groups = [
    { title: 'Today', items: [] as NotificationItem[] },
    { title: 'This week', items: [] as NotificationItem[] },
    { title: 'Earlier', items: [] as NotificationItem[] }
  ]
  for (const note of notifications.value) {
    const at = new Date(note.created_at).getTime()
    groups[at >= startOfToday ? 0 : at >= weekAgo ? 1 : 2]!.items.push(note)
  }
  return groups.filter(g => g.items.length)
})

// Accept/decline PAL requests right from the notification.
const palRequestIds = ref<Record<string, string>>({})
const palState = ref<Record<string, 'pending' | 'accept' | 'decline'>>({})
const loadPalRequests = async () => {
  try {
    const res = await $fetch<{ incoming?: { requestId: string, user: { user_id?: string, id?: string } | null }[] }>('/api/pals/requests')
    for (const r of res.incoming ?? []) {
      const uid = r.user?.user_id ?? r.user?.id
      if (!uid) continue
      palRequestIds.value[uid] = r.requestId
      palState.value[uid] = 'pending'
    }
  } catch { /* actions are optional */ }
}
const respondPal = async (userId: string, action: 'accept' | 'decline') => {
  const requestId = palRequestIds.value[userId]
  if (!requestId) return
  palState.value[userId] = action
  try {
    await $fetch('/api/pals/respond', { method: 'POST', body: { requestId, action } })
    void refreshCounts()
  } catch {
    palState.value[userId] = 'pending'
  }
}

onMounted(async () => {
  void loadPalRequests()
  try {
    const res = await $fetch<{ data: NotificationItem[] }>('/api/user/notifications', { query: { limit: 50 } })
    notifications.value = res.data ?? []
    if (notifications.value.some(note => !note.is_read)) await markNotificationsRead()
  } catch (error) {
    console.error('Error loading notifications:', error)
  }
})

const EVENT_META: Record<string, { label: string, icon: string }> = {
  COMMENT_ADDED: { label: 'Comment', icon: 'message-circle' },
  COMMENT_REPLY: { label: 'Reply', icon: 'message-circle' },
  MENTION: { label: 'Mention', icon: 'message-circle' },
  TAG: { label: 'Tagged', icon: 'message-circle' },
  POST_LIKE: { label: 'Like', icon: 'heart' },
  GIFT_RECEIVED: { label: 'Gift', icon: 'gift' },
  MISSED_CALL: { label: 'Missed call', icon: 'phone-missed' },
  PAL_REQUEST: { label: 'PAL request', icon: 'user-plus' },
  PAL_ACCEPTED: { label: 'New PAL', icon: 'users' },
  FOLLOW_RECEIVED: { label: 'New follower', icon: 'user-plus' },
  STREAM_LIVE: { label: 'Live', icon: 'radio' },
  ESCROW_UPDATE: { label: 'Escrow', icon: 'alert-circle' },
  POST_SHARED: { label: 'Share', icon: 'repeat' },
  PAGE_FOLLOWED: { label: 'Page follower', icon: 'flag' },
  SYSTEM_ALERT: { label: 'Viorp', icon: 'bell' }
}

const metaFor = (note: NotificationItem) => EVENT_META[note.event_type] ?? { label: 'Update', icon: 'bell' }

const POST_EVENTS = new Set(['COMMENT_ADDED', 'COMMENT_REPLY', 'MENTION', 'TAG', 'POST_LIKE', 'POST_SHARED'])

const linkFor = (note: NotificationItem): string => {
  const lower = (note.message_text || '').toLowerCase()
  // Gift source ids can be a post, chat, stream or status; the wallet is where gifts are opened.
  if (note.event_type === 'GIFT_RECEIVED') return '/wallet'
  if (lower.includes('your status')) return '/my-status'
  if (lower.includes('their status') && note.notifier_id) return `/status?u=${note.notifier_id}`
  if (POST_EVENTS.has(note.event_type) && note.source_id) return `/posts/${note.source_id}`
  if (note.event_type === 'MISSED_CALL' && note.notifier_id) return `/chat?user=${note.notifier_id}`
  if (note.event_type.startsWith('PAL_')) return '/pal'
  if (note.event_type === 'FOLLOW_RECEIVED' && note.notifier_id) return `/profile/${note.notifier_id}`
  if (note.event_type === 'PAGE_FOLLOWED' && note.source_id) return `/pages/${note.source_id}`
  if (note.event_type === 'STREAM_LIVE' && note.source_id) return `/stream/${note.source_id}`
  if (note.event_type === 'GIFT_RECEIVED') return '/wallet'
  const text = (note.message_text || '').toLowerCase()
  if (text.includes('verif')) return '/profile'
  if (text.includes('ad ') || text.includes('campaign')) return note.source_id ? `/ads/${note.source_id}` : '/ads'
  if (text.includes('withdraw') || text.includes('wallet') || text.includes('deposit')) return '/wallet'
  return '/notifications'
}

function formatTime(ts: string) {
  return new Date(ts).toLocaleString()
}
</script>

<style scoped>
.notification-link { display: flex; align-items: flex-start; gap: 0.75rem; color: inherit; text-decoration: none; flex: 1; min-width: 0; }
.notification-icon { flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; width: 2rem; height: 2rem; border-radius: 999px; background: rgba(59, 130, 246, 0.15); color: #60a5fa; }
.notification-content { min-width: 0; overflow-wrap: anywhere; }
.notification-group { margin: 1rem 0 0.5rem; font-size: 0.8rem; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: #94a3b8; }
.notification-avatar { position: relative; flex-shrink: 0; width: 2.75rem; height: 2.75rem; display: inline-flex; align-items: center; justify-content: center; }
.notification-avatar img { width: 100%; height: 100%; object-fit: cover; border-radius: 999px; }
.notification-badge { position: absolute; right: -2px; bottom: -2px; display: inline-flex; align-items: center; justify-content: center; width: 1.15rem; height: 1.15rem; border-radius: 999px; background: #3b82f6; color: #fff; box-shadow: 0 0 0 2px #1e293b; }
.notification-name { color: #fff; font-weight: 700; margin-right: 0.25rem; }
.notification-actions { display: flex; gap: 0.5rem; margin: 0.6rem 0 0 3.5rem; }
.n-btn { padding: 0.4rem 1rem; font-size: 0.85rem; font-weight: 600; color: #e2e8f0; background: #334155; border: 0; border-radius: 0.5rem; cursor: pointer; }
.n-btn.primary { color: #fff; background: #4f46e5; }
.n-done { font-size: 0.85rem; color: #94a3b8; }
.notification-type { margin-right: 0.35rem; color: #93c5fd; }
.notification-item.unread {
  border-left: 3px solid #ef4444;
  background: rgba(239, 68, 68, 0.08);
}

.notifications-page {
  max-width: 800px;
  margin: 0 auto;
  padding: 2rem;
  background: #0f172a;
  min-height: 100vh;
}

.page-header {
  margin-bottom: 2rem;
}

.page-header h3 {
  font-size: 1.75rem;
  font-weight: bold;
  color: white;
}

.notifications-loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 50vh;
  color: #cbd5e1;
}

.spinner {
  width: 40px;
  height: 40px;
  border: 3px solid #334155;
  border-top-color: #3b82f6;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.notifications-list {
  list-style: none;
  padding: 0;
  margin: 0;
}

.notification-item {
  background: #1e293b;
  border: 1px solid #334155;
  border-radius: 8px;
  padding: 1rem;
  margin-bottom: 1rem;
  transition: all 0.3s;
}

.notification-item:hover {
  border-color: #3b82f6;
  transform: translateX(4px);
}

.notification-content {
  margin-bottom: 0.5rem;
}

.notification-type {
  color: #3b82f6;
  font-weight: 700;
  margin-right: 0.5rem;
}

.notification-message {
  color: #e2e8f0;
}

.notification-time {
  display: block;
  font-size: 0.8rem;
  color: #94a3b8;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 4rem 2rem;
  text-align: center;
  color: #94a3b8;
}

.empty-state p {
  margin-top: 1rem;
  font-size: 1.125rem;
}
</style>
