import { requireAuth } from '~/server/gateway/auth/auth-bouncer'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { getStaffAccess } from '~/server/utils/staff-access'

/** Final dispute decision by an admin, manager, P2P admin, dispute decider or support manager. */
export default defineEventHandler(async (event) => {
  const user = await requireAuth(event)
  const id = getRouterParam(event, 'id')
  const body = await readBody<{ action?: 'release' | 'cancel', note?: string }>(event)
  if (!id) throw createError({ statusCode: 400, statusMessage: 'Trade id is required' })
  if (body?.action !== 'release' && body?.action !== 'cancel') throw createError({ statusCode: 400, statusMessage: 'action must be release or cancel' })
  const note = (body.note ?? '').trim().slice(0, 1000)
  if (!note) throw createError({ statusCode: 400, statusMessage: 'Write the reason for the decision' })

  const access = await getStaffAccess(user.id)
  if (!access.canDecideDisputes) throw createError({ statusCode: 403, statusMessage: 'Dispute decider access required' })

  const { error } = await getServiceClient().rpc('decide_p2p_dispute' as never, {
    p_trade: id, p_actor: user.id, p_action: body.action, p_note: note,
  } as never)
  if (error) throw createError({
    statusCode: error.code === '42501' ? 403 : error.code === 'P0002' ? 404 : error.code.startsWith('22') ? 400 : 500,
    statusMessage: error.code.startsWith('22') || ['42501', 'P0002'].includes(error.code) ? error.message : 'Could not decide dispute',
  })
  return { success: true }
})
