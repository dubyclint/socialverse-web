// Web Push (VAPID) so calls and alerts reach this browser while the Viorp tab is closed.
import { ref } from 'vue'
import { Capacitor } from '@capacitor/core'

const toKey = (b64: string) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, c => c.charCodeAt(0))
}

const permission = ref<NotificationPermission | 'unsupported'>('default')
const subscribed = ref(false)

export function useWebPush() {
  const supported = import.meta.client && !Capacitor.isNativePlatform()
    && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (import.meta.client) permission.value = supported ? Notification.permission : 'unsupported'

  /** Subscribes (or refreshes) this browser for the signed-in user; only when permission is already granted. */
  const sync = async () => {
    if (!supported || Notification.permission !== 'granted') return false
    try {
      const { key } = await $fetch<{ key: string }>('/api/push/vapid')
      if (!key) return false
      const reg = await navigator.serviceWorker.ready
      let sub = await reg.pushManager.getSubscription()
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(key) })
      await $fetch('/api/push/web', { method: 'POST', body: sub.toJSON() })
      subscribed.value = true
      return true
    } catch { return false }
  }

  /** Asks for notification permission (must run from a tap) and subscribes. */
  const enable = async () => {
    if (!supported) return false
    permission.value = await Notification.requestPermission()
    return sync()
  }

  /** Drops this browser's subscription (sign-out); the server prunes it on the next 410. */
  const unsubscribe = async () => {
    if (!supported) return
    subscribed.value = false
    try { await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe() } catch { /* already gone */ }
  }

  return { supported, permission, subscribed, sync, enable, unsubscribe }
}
