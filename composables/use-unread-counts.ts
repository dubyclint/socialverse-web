import { onBeforeUnmount, onMounted } from 'vue'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { useSupabaseClient, useSupabaseUser } from '#imports'
import { useSocket } from '~/composables/use-socket'
import { useRingtone } from '~/composables/use-ringtone'

const POLL_MS = 30_000
let subscribers = 0
let timer: ReturnType<typeof setInterval> | null = null
let channel: RealtimeChannel | null = null
let socketBound = false

/** System notification when the tab is in the background and the user allowed it. */
const notifyDevice = (title: string, body: string, url: string) => {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  if (document.visibilityState === 'visible') return
  void navigator.serviceWorker?.getRegistration().then((reg) => {
    if (reg) void reg.showNotification(title, { body, icon: '/icons/icon-192x192.png', tag: url, data: { url } })
    else new Notification(title, { body, icon: '/icons/icon-192x192.png' })
  })
}

// Browsers ignore permission prompts that aren't triggered by a user gesture.
if (typeof window !== 'undefined' && typeof Notification !== 'undefined' && Notification.permission === 'default') {
  const ask = () => {
    window.removeEventListener('pointerdown', ask)
    void Notification.requestPermission()
  }
  window.addEventListener('pointerdown', ask)
}

/** App-wide unread badges for notifications and chat, shared across headers and sidebars. */
export const useUnreadCounts = () => {
  const notifications = useState<number>('unread-notifications', () => 0)
  const chat = useState<number>('unread-chat', () => 0)
  const palRequests = useState<number>('pending-pal-requests', () => 0)
  const gifts = useState<number>('unread-gifts', () => 0)
  const supabase = useSupabaseClient()
  const user = useSupabaseUser()
  const { socket } = useSocket()
  const ringtone = useRingtone()
  const route = useRoute()

  const refresh = async (): Promise<void> => {
    const [n, c, p] = await Promise.allSettled([
      $fetch<{ unread: number, gifts?: number }>('/api/user/notifications', { query: { limit: 1 } }),
      $fetch<{ total: number }>('/api/chat/unread'),
      $fetch<{ incoming?: unknown[] }>('/api/pals/requests')
    ])
    if (n.status === 'fulfilled') {
      notifications.value = n.value.unread ?? 0
      gifts.value = n.value.gifts ?? 0
    }
    if (c.status === 'fulfilled') chat.value = c.value.total ?? 0
    if (p.status === 'fulfilled') palRequests.value = p.value.incoming?.length ?? 0
  }

  const markGiftsSeen = async (): Promise<void> => {
    gifts.value = 0
    await $fetch('/api/notifications/read-gifts', { method: 'POST' }).catch(() => undefined)
  }

  const markNotificationsRead = async (): Promise<void> => {
    notifications.value = 0
    await $fetch('/api/notifications/read-all', { method: 'POST' })
  }

  const myId = () => {
    const u = user.value as { id?: string, sub?: string } | null
    return u?.id ?? u?.sub ?? null
  }

  const subscribe = () => {
    const id = myId()
    if (id && !channel) {
      channel = supabase
        .channel(`notifications:${id}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${id}` }, (payload) => {
          const row = payload.new as { message_text?: string, event_type?: string, notifier_id?: string | null }
          // Gifts stay "unopened" until the user opens them on the wallet.
          if (row.event_type === 'GIFT_RECEIVED') gifts.value += 1
          if (route.path !== '/notifications') notifications.value += 1
          if (useUserSettings().settings.value.notifications?.sound !== false) ringtone.ping('notify')
          const body = row.message_text || 'You have a new notification'
          if (!row.notifier_id) {
            notifyDevice('Viorp', body, '/notifications')
            return
          }
          void $fetch<{ data: { notifier: { display_name?: string | null, username?: string | null } | null }[] }>('/api/user/notifications', { query: { limit: 1 } })
            .then(res => res.data?.[0]?.notifier)
            .catch(() => null)
            .then(who => notifyDevice(who?.display_name || who?.username || 'Viorp', body, '/notifications'))
        })
        .subscribe()
    }

    if (socket && !socketBound) {
      socketBound = true
      socket.on('chat:message', (msg: { senderId?: string, senderName?: string, content?: string }) => {
        if (!msg?.senderId || msg.senderId === myId()) return
        const prefs = useUserSettings().settings.value.notifications
        if (prefs?.conversationTones !== false) ringtone.ping('message', prefs?.messageTone)
        notifyDevice(msg.senderName || 'New message', msg.content || 'Sent an attachment', '/chat')
        setTimeout(() => void refresh(), 800)
      })
    }
  }

  const onVisible = () => {
    if (document.visibilityState === 'visible') void refresh()
  }

  /** Keeps the counts fresh while the calling component is mounted. */
  const track = () => {
    onMounted(() => {
      subscribers += 1
      void refresh()
      subscribe()
      if (!timer) {
        // Hidden tabs skip the poll; returning to the tab refreshes at once (onVisible).
        timer = setInterval(() => { if (document.visibilityState === 'visible') void refresh() }, POLL_MS)
        document.addEventListener('visibilitychange', onVisible)
      }
    })
    onBeforeUnmount(() => {
      subscribers -= 1
      if (subscribers <= 0 && timer) {
        clearInterval(timer)
        timer = null
        document.removeEventListener('visibilitychange', onVisible)
        if (channel) void supabase.removeChannel(channel)
        channel = null
      }
    })
  }

  const label = (count: number) => (count > 99 ? '99+' : String(count))

  return { notifications, chat, palRequests, gifts, refresh, markNotificationsRead, markGiftsSeen, track, label }
}
