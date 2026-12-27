import { requireUser } from '~/server/utils/auth'
import { enforceRateLimit } from '~/server/utils/rate-limit'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { loadTitle, walletError } from '~/server/utils/cinema'

/** Wallet unlock of a paid title; the creator's share is held in escrow before payout. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  await enforceRateLimit(event, 'cinema:unlock', { limit: 10, windowMs: 60_000 }, user.id)
  const t = await loadTitle(String(getRouterParam(event, 'id')))
  const { price } = await readBody<{ price?: number }>(event).catch(() => ({ price: undefined }))
  if (Number(price) !== Number(t.price_pew)) throw createError({ statusCode: 409, statusMessage: `The price is now ${t.price_pew} PEW. Check it and try again.` })
  const { data, error } = await getServiceClient().rpc('cinema_unlock' as never, { p_user: user.id, p_title: t.id } as never)
  if (error) throw walletError(error)
  return { charged: Number(data) }
})
