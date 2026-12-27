import { requireUser } from '~/server/utils/auth'
import { enforceRateLimit } from '~/server/utils/rate-limit'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { getCinemaSettings, walletError } from '~/server/utils/cinema'

/** Buys or extends 30 days of the Movies & Music subscription from the wallet. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  await enforceRateLimit(event, 'cinema:subscribe', { limit: 5, windowMs: 60_000 }, user.id)
  const { price } = await readBody<{ price?: number }>(event).catch(() => ({ price: undefined }))
  const { subscription_price_pew } = await getCinemaSettings()
  if (Number(price) !== Number(subscription_price_pew)) throw createError({ statusCode: 409, statusMessage: `The subscription is now ${subscription_price_pew} PEW. Check it and try again.` })
  const { data, error } = await getServiceClient().rpc('cinema_subscribe' as never, { p_user: user.id } as never)
  if (error) throw walletError(error)
  return { expires_at: data as unknown as string }
})
