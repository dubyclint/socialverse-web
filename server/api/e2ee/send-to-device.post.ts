import { enforceRateLimit } from '~/server/utils/rate-limit'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { chatPartners, fromMxid, requireDevice, validDeviceId } from '~/server/utils/e2ee'

/** Matrix `PUT /sendToDevice`: queues encrypted room keys for partner devices. */
export default defineEventHandler(async (event) => {
  const { user } = await requireDevice(event)
  await enforceRateLimit(event, 'e2ee:todevice', { limit: 120, windowMs: 60_000 }, user.id)
  const body = await readBody<{ event_type?: string, messages?: Record<string, Record<string, unknown>> }>(event)
  const type = String(body?.event_type || '')
  if (!/^m\.[a-z_.]+$/.test(type)) throw createError({ statusCode: 400, statusMessage: 'Bad event type' })
  const entries = Object.entries(body?.messages ?? {}).slice(0, 100)
  const allowed = await chatPartners(user.id, entries.map(([m]) => fromMxid(m) ?? ''))
  const db = getServiceClient()
  const rows: { user_id: string, device_id: string, sender_id: string, event_type: string, content: unknown }[] = []
  for (const [mxid, devices] of entries) {
    const uid = fromMxid(mxid)
    if (!uid || !allowed.has(uid)) continue
    let targets = Object.entries(devices ?? {})
    if (targets.some(([d]) => d === '*')) {
      const { data } = await db.from('e2ee_devices' as never).select('device_id').eq('user_id', uid)
      const content = targets.find(([d]) => d === '*')![1]
      targets = ((data ?? []) as { device_id: string }[]).map(r => [r.device_id, content])
    }
    for (const [deviceId, content] of targets.slice(0, 20)) {
      if (!validDeviceId(deviceId) || JSON.stringify(content).length > 20_000) continue
      rows.push({ user_id: uid, device_id: deviceId, sender_id: user.id, event_type: type, content })
    }
  }
  if (rows.length) {
    const { error } = await db.from('e2ee_to_device' as never).insert(rows as never)
    if (error) throw createError({ statusCode: 500, statusMessage: 'Not sent' })
  }
  return {}
})
