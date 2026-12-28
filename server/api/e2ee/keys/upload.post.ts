import { enforceRateLimit } from '~/server/utils/rate-limit'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { fromMxid, otkCounts, requireDevice } from '~/server/utils/e2ee'

type Keys = Record<string, unknown>

/** Matrix `POST /keys/upload`: this device's public identity keys plus one-time and fallback keys. */
export default defineEventHandler(async (event) => {
  const { user, deviceId } = await requireDevice(event)
  await enforceRateLimit(event, 'e2ee:upload', { limit: 30, windowMs: 60_000 }, user.id)
  const body = await readBody<{ device_keys?: Keys & { user_id?: string, device_id?: string }, one_time_keys?: Record<string, Keys>, fallback_keys?: Record<string, Keys> }>(event)
  const db = getServiceClient()

  if (body?.device_keys) {
    const dk = body.device_keys
    if (fromMxid(String(dk.user_id)) !== user.id || dk.device_id !== deviceId) throw createError({ statusCode: 400, statusMessage: 'Device keys do not match this device' })
    if (JSON.stringify(dk).length > 8000) throw createError({ statusCode: 413, statusMessage: 'Device keys too large' })
    const { data: existing } = await db.from('e2ee_devices' as never).select('device_keys').eq('user_id', user.id).eq('device_id', deviceId).maybeSingle()
    const prev = (existing as { device_keys: { keys?: Keys } } | null)?.device_keys
    // Identity keys are permanent for a device id; a different key means a different device.
    if (prev && JSON.stringify(prev.keys) !== JSON.stringify(dk.keys)) throw createError({ statusCode: 409, statusMessage: 'Device id already has other keys' })
    const { error } = await db.from('e2ee_devices' as never).upsert({ user_id: user.id, device_id: deviceId, device_keys: dk, updated_at: new Date().toISOString() } as never)
    if (error) throw createError({ statusCode: 500, statusMessage: 'Keys not saved' })
  }

  const rows: { user_id: string, device_id: string, key_id: string, algorithm: string, key: Keys, fallback: boolean }[] = []
  const collect = (keys: Record<string, Keys> | undefined, fallback: boolean) => {
    for (const [id, key] of Object.entries(keys ?? {}).slice(0, 100)) {
      const [algorithm, keyId] = id.split(':')
      if (!algorithm || !keyId || JSON.stringify(key).length > 2000) continue
      rows.push({ user_id: user.id, device_id: deviceId, key_id: id, algorithm, key, fallback })
    }
  }
  collect(body?.one_time_keys, false)
  collect(body?.fallback_keys, true)
  if (rows.length) {
    const { count } = await db.from('e2ee_devices' as never).select('device_id', { count: 'exact', head: true }).eq('user_id', user.id).eq('device_id', deviceId)
    if (!count) throw createError({ statusCode: 400, statusMessage: 'Upload device keys first' })
    if (rows.some(r => r.fallback)) await db.from('e2ee_one_time_keys' as never).delete().eq('user_id', user.id).eq('device_id', deviceId).eq('fallback', true)
    const { error } = await db.from('e2ee_one_time_keys' as never).upsert(rows as never, { ignoreDuplicates: true })
    if (error) throw createError({ statusCode: 500, statusMessage: 'Keys not saved' })
  }
  const { counts } = await otkCounts(user.id, deviceId)
  return { one_time_key_counts: counts }
})
