import { getServiceClient } from './supabase-admin'
import { sendFcm } from './fcm'
import { sendWebPush } from './web-push'

/** Pushes a notification to the user's native device (FCM) and subscribed browsers (Web Push). */
export async function sendPushAlert(
  userId: string,
  title: string,
  body: string,
  options: { data?: Record<string, string>, channel?: string, ttl?: number, dataOnly?: boolean } = {}
): Promise<boolean> {
  const web = sendWebPush(userId, { title, body, ...options.data }, options.ttl ?? 86400, options.channel === 'calls' || options.data?.type === 'call')
    .catch(() => false)
  try {
    const admin = getServiceClient()
    const { data: user } = await admin.from('user').select('push_token').eq('user_id', userId).maybeSingle()
    const token = user?.push_token
    let native = false
    if (token) {
      const result = await sendFcm({ token, title, body, ...options })
      if (result === 'invalid') await admin.from('user').update({ push_token: null }).eq('user_id', userId)
      native = result === 'sent'
    }
    return (await web) || native
  } catch (error) {
    console.error('Error sending push alert:', error)
    return false
  }
}
