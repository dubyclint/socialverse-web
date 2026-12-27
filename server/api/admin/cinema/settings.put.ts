import { requireStaff } from '~/server/utils/staff'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { CINEMA_LIMITS, getCinemaSettings } from '~/server/utils/cinema'

/** Admin: subscription price, base prices, creator margin bounds and share, escrow days, auto-free range. */
export default defineEventHandler(async (event) => {
  await requireStaff(event, 'admin')
  const body = await readBody<Record<string, unknown>>(event)
  const next = await getCinemaSettings()
  for (const k of Object.keys(CINEMA_LIMITS) as (keyof typeof CINEMA_LIMITS)[]) {
    if (body?.[k] === undefined) continue
    const v = Number(body[k]); const [min, max] = CINEMA_LIMITS[k]
    if (!Number.isFinite(v) || v < min || v > max) throw createError({ statusCode: 400, statusMessage: `${k} must be between ${min} and ${max}` })
    next[k] = v
  }
  if (typeof body?.ads_on_free === 'boolean') next.ads_on_free = body.ads_on_free
  if (next.margin_min_pct > next.margin_max_pct) throw createError({ statusCode: 400, statusMessage: 'Minimum margin must not exceed maximum margin' })
  if (next.auto_free_min_months > next.auto_free_max_months) throw createError({ statusCode: 400, statusMessage: 'Auto-free minimum must not exceed maximum' })
  const { error } = await getServiceClient().from('platform_configurations').upsert({ config_key: 'cinema_settings', config_values: next } as never, { onConflict: 'config_key' })
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return next
})
