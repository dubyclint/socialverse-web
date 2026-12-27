import { enforceRateLimit } from '~/server/utils/rate-limit'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { chatPartners, fromMxid, requireDevice, validDeviceId } from '~/server/utils/e2ee'

/** Matrix `POST /keys/claim`: one one-time (or fallback) key per partner device, to start an Olm session. */
export default defineEventHandler(async (event) => {
  const { user } = await requireDevice(event)
  await enforceRateLimit(event, 'e2ee:claim', { limit: 60, windowMs: 60_000 }, user.id)
  const body = await readBody<{ one_time_keys?: Record<string, Record<string, string>> }>(event)
  const wanted = Object.entries(body?.one_time_keys ?? {}).slice(0, 100)
  const allowed = await chatPartners(user.id, wanted.map(([m]) => fromMxid(m) ?? ''))
  const db = getServiceClient()
  const one_time_keys: Record<string, Record<string, Record<string, unknown>>> = {}
  for (const [mxid, devices] of wanted) {
    const uid = fromMxid(mxid)
    if (!uid || !allowed.has(uid)) continue
    for (const [deviceId, algorithm] of Object.entries(devices ?? {}).slice(0, 20)) {
      if (!validDeviceId(deviceId)) continue
      const { data } = await db.rpc('e2ee_claim_key' as never, { p_user: uid, p_device: deviceId, p_algorithm: String(algorithm) } as never)
      const row = (data as { key_id: string, key: unknown }[] | null)?.[0]
      if (row) ((one_time_keys[mxid] ??= {})[deviceId] = { [row.key_id]: row.key })
    }
  }
  return { one_time_keys, failures: {} }
})
