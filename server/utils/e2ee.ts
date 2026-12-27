import type { H3Event } from 'h3'
import { requireUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'

export const E2EE_SERVER = 'viorp.com'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const toMxid = (userId: string) => `@${userId}:${E2EE_SERVER}`
export const fromMxid = (mxid: string): string | null => {
  const m = /^@([0-9a-f-]{36}):(.+)$/i.exec(String(mxid))
  return m && m[2] === E2EE_SERVER && UUID.test(m[1]!) ? m[1]!.toLowerCase() : null
}
export const validDeviceId = (d: unknown): d is string => typeof d === 'string' && /^[A-Za-z0-9_-]{4,64}$/.test(d)

/** Signed-in user plus the device id the client sends in `x-e2ee-device`. */
export const requireDevice = async (event: H3Event) => {
  const user = await requireUser(event)
  const deviceId = getHeader(event, 'x-e2ee-device')
  if (!validDeviceId(deviceId)) throw createError({ statusCode: 400, statusMessage: 'Missing device id' })
  return { user, deviceId }
}

/** Users (from `ids`) who share at least one chat with `me`; keys and to-device traffic stay between chat partners. */
export const chatPartners = async (me: string, ids: string[]): Promise<Set<string>> => {
  const wanted = [...new Set(ids.filter(id => UUID.test(id)))]
  const ok = new Set<string>(wanted.includes(me) ? [me] : [])
  const others = wanted.filter(id => id !== me)
  if (!others.length) return ok
  const db = getServiceClient()
  const { data: mine } = await db.from('chat_room_members').select('room_id').eq('user_id', me)
  const rooms = (mine ?? []).map(r => r.room_id as string)
  if (!rooms.length) return ok
  const { data } = await db.from('chat_room_members').select('user_id').in('room_id', rooms).in('user_id', others)
  for (const r of data ?? []) ok.add(r.user_id as string)
  return ok
}

export const otkCounts = async (userId: string, deviceId: string) => {
  const { data } = await getServiceClient().from('e2ee_one_time_keys' as never).select('algorithm, fallback').eq('user_id', userId).eq('device_id', deviceId)
  const counts: Record<string, number> = {}
  const fallbacks: string[] = []
  for (const r of (data ?? []) as { algorithm: string, fallback: boolean }[]) {
    if (r.fallback) fallbacks.push(r.algorithm)
    else counts[r.algorithm] = (counts[r.algorithm] ?? 0) + 1
  }
  return { counts, fallbacks: [...new Set(fallbacks)] }
}
