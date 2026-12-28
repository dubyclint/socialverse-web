import { AccessToken } from 'livekit-server-sdk'

/** LiveKit Cloud (SFU) for calls; the mesh WebRTC path is the automatic fallback. */
const env = (key: string) => String(process.env[key] || '').trim()

export const livekitUrl = () => {
  const url = env('LIVEKIT_URL')
  if (!url) return ''
  return /^(wss?|https?):\/\//i.test(url) ? url.replace(/^http/i, 'ws') : `wss://${url}`
}

// Set after a quota/billing rejection so later calls skip LiveKit instead of waiting for it to fail.
let downUntil = 0
const QUOTA_BACKOFF_MS = 6 * 3600_000
const ERROR_BACKOFF_MS = 10 * 60_000
let recentFailures: number[] = []

export const livekitAvailable = () =>
  Boolean(livekitUrl() && env('LIVEKIT_API_KEY') && env('LIVEKIT_API_SECRET')) && Date.now() >= downUntil

/** Quota-type rejections switch LiveKit off for hours; plain connection failures only after several in a short time. */
export const reportLivekitFailure = (reason: string) => {
  const r = reason.toLowerCase()
  if (/quota|limit|exceed|402|429|billing|payment|suspend|not allowed|unauthori|401|403/.test(r)) {
    downUntil = Date.now() + QUOTA_BACKOFF_MS
    console.warn('[livekit] disabled after rejection:', reason.slice(0, 200))
    return
  }
  const now = Date.now()
  recentFailures = [...recentFailures.filter(t => now - t < 5 * 60_000), now]
  if (recentFailures.length >= 3) {
    downUntil = now + ERROR_BACKOFF_MS
    recentFailures = []
    console.warn('[livekit] disabled for 10 minutes after repeated connection failures')
  }
}

export const livekitToken = async (room: string, identity: string, name?: string) => {
  const at = new AccessToken(env('LIVEKIT_API_KEY'), env('LIVEKIT_API_SECRET'), { identity, name, ttl: '2h' })
  at.addGrant({ room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: false })
  return await at.toJwt()
}
