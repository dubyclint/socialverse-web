import { enforceRateLimit } from '~/server/utils/rate-limit'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { chatPartners, fromMxid, requireDevice, toMxid } from '~/server/utils/e2ee'

/** Matrix `POST /keys/query`: public device keys of chat partners. */
export default defineEventHandler(async (event) => {
  const { user } = await requireDevice(event)
  await enforceRateLimit(event, 'e2ee:query', { limit: 120, windowMs: 60_000 }, user.id)
  const body = await readBody<{ device_keys?: Record<string, string[]> }>(event)
  const ids = Object.keys(body?.device_keys ?? {}).slice(0, 200).map(fromMxid).filter((x): x is string => Boolean(x))
  const allowed = await chatPartners(user.id, ids)
  const device_keys: Record<string, Record<string, unknown>> = {}
  for (const id of allowed) device_keys[toMxid(id)] = {}
  if (allowed.size) {
    const { data } = await getServiceClient().from('e2ee_devices' as never).select('user_id, device_id, device_keys').in('user_id', [...allowed])
    for (const r of (data ?? []) as { user_id: string, device_id: string, device_keys: unknown }[]) device_keys[toMxid(r.user_id)]![r.device_id] = r.device_keys
  }
  return { device_keys, failures: {}, master_keys: {}, self_signing_keys: {}, user_signing_keys: {} }
})
