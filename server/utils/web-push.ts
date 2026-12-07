import webpush from 'web-push'
import { getServiceClient } from './supabase-admin'

let configured: boolean | null = null
const configure = () => {
  if (configured !== null) return configured
  const pub = process.env.VAPID_PUBLIC_KEY
  const priv = process.env.VAPID_PRIVATE_KEY
  configured = Boolean(pub && priv)
  if (configured) webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:support@viorp.com', pub!, priv!)
  return configured
}

// Browser push services only, so a stored endpoint can't make the server call arbitrary hosts.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /^[a-z0-9.-]+\.push\.apple\.com$/, /^[a-z0-9.-]+\.notify\.windows\.com$/]
export const isPushEndpoint = (endpoint: string) => {
  try {
    const url = new URL(endpoint)
    return url.protocol === 'https:' && !url.port && PUSH_HOSTS.some(re => re.test(url.hostname))
  } catch { return false }
}

export const vapidPublicKey = () => process.env.VAPID_PUBLIC_KEY || ''

/** Sends a Web Push to every browser the user subscribed; drops subscriptions the push service reports gone. */
export async function sendWebPush(userId: string, payload: Record<string, unknown>, ttlSeconds = 86400, urgent = false): Promise<boolean> {
  if (!configure()) return false
  const admin = getServiceClient()
  const { data: subs } = await admin.from('web_push_subscriptions').select('endpoint, p256dh, auth').eq('user_id', userId)
  const valid = (subs ?? []).filter((s: { endpoint: string }) => isPushEndpoint(s.endpoint))
  if (!valid.length) return false
  const body = JSON.stringify(payload)
  const results = await Promise.all(valid.map(async (s: { endpoint: string, p256dh: string, auth: string }) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { TTL: ttlSeconds, urgency: urgent ? 'high' : 'normal', timeout: 10_000 })
      return true
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode
      if (status === 404 || status === 410) await admin.from('web_push_subscriptions').delete().eq('endpoint', s.endpoint)
      return false
    }
  }))
  return results.some(Boolean)
}
