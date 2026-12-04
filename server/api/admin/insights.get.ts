import { getQuery } from 'h3'
import { requireStaff } from '~/server/utils/staff'
import { getServiceClient } from '~/server/utils/supabase-admin'

/** Control dashboard insights: users by country/gender/age, activity hours, feature usage. Cached 5 min per window. */
const cache = new Map<number, { at: number, data: unknown }>()
export default defineEventHandler(async (event) => {
  await requireStaff(event, 'metrics')
  const days = Math.min(365, Math.max(1, Number(getQuery(event).days) || 30))
  const hit = cache.get(days)
  if (hit && Date.now() - hit.at < 300_000) return hit.data
  const { data, error } = await getServiceClient().rpc('admin_audience_insights' as never, { p_days: days } as never)
  if (error) throw createError({ statusCode: 500, statusMessage: 'Could not load insights' })
  cache.set(days, { at: Date.now(), data })
  return data
})
