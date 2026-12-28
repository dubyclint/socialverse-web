import { enforceRateLimit } from '~/server/utils/rate-limit'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { otkCounts, requireDevice, toMxid } from '~/server/utils/e2ee'

/**
 * Matrix-style sync for this device: pending to-device events (the ids of the last batch come back in `ack`
 * once processed, so a row that commits late is never skipped), partners whose
 * devices changed since `devicesSince`, and the one-time key counts so the client can top them up.
 */
export default defineEventHandler(async (event) => {
  const { user, deviceId } = await requireDevice(event)
  await enforceRateLimit(event, 'e2ee:sync', { limit: 120, windowMs: 60_000 }, user.id)
  const body = await readBody<{ ack?: unknown[], devicesSince?: string }>(event)
  const db = getServiceClient()
  const ack = (Array.isArray(body?.ack) ? body.ack : []).map(Number).filter(n => Number.isSafeInteger(n) && n > 0).slice(0, 100)
  if (ack.length) await db.from('e2ee_to_device' as never).delete().eq('user_id', user.id).eq('device_id', deviceId).in('id', ack)
  const { data: inbox } = await db.from('e2ee_to_device' as never).select('id, sender_id, event_type, content')
    .eq('user_id', user.id).eq('device_id', deviceId).order('id').limit(100)
  const events = (inbox ?? []) as { id: number, sender_id: string, event_type: string, content: unknown }[]

  const now = new Date().toISOString()
  let changed: string[] = []
  const devicesSince = body?.devicesSince && !Number.isNaN(Date.parse(body.devicesSince)) ? body.devicesSince : null
  if (devicesSince) {
    const { data: mine } = await db.from('chat_room_members').select('room_id').eq('user_id', user.id)
    const rooms = (mine ?? []).map(r => r.room_id as string)
    if (rooms.length) {
      const { data: partners } = await db.from('chat_room_members').select('user_id').in('room_id', rooms)
      const ids = [...new Set((partners ?? []).map(p => p.user_id as string))]
      if (ids.length) {
        const { data: devs } = await db.from('e2ee_devices' as never).select('user_id').in('user_id', ids).gt('updated_at', devicesSince)
        changed = [...new Set(((devs ?? []) as { user_id: string }[]).map(d => toMxid(d.user_id)))]
      }
    }
  }
  const { counts, fallbacks } = await otkCounts(user.id, deviceId)
  return {
    to_device: { events: events.map(e => ({ type: e.event_type, sender: toMxid(e.sender_id), content: e.content })) },
    ack: events.map(e => e.id),
    more: events.length === 100,
    device_lists: { changed, left: [] },
    device_one_time_keys_count: counts,
    device_unused_fallback_key_types: fallbacks,
    now
  }
})
