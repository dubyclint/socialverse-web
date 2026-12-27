import { requireUser } from '~/server/utils/auth'
import { enforceRateLimit } from '~/server/utils/rate-limit'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { loadTitle } from '~/server/utils/cinema'

/** Copyright claim: freezes the title's escrowed earnings until an admin resolves it. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  await enforceRateLimit(event, 'cinema:claim', { limit: 5, windowMs: 60 * 60_000 }, user.id)
  const t = await loadTitle(String(getRouterParam(event, 'id')))
  const body = await readBody<{ reason?: string, evidence_url?: string }>(event)
  const reason = String(body?.reason || '').trim()
  if (reason.length < 10) throw createError({ statusCode: 400, statusMessage: 'Describe the work you own (at least 10 characters)' })
  const evidence = String(body?.evidence_url || '').trim()
  if (evidence && !/^https:\/\//i.test(evidence)) throw createError({ statusCode: 400, statusMessage: 'Evidence must be an https link' })
  const { error } = await getServiceClient().from('media_claims' as never).insert({ title_id: t.id, claimant_id: user.id, reason: reason.slice(0, 2000), evidence_url: evidence || null } as never)
  if (error) throw createError({ statusCode: 500, statusMessage: 'Claim not saved' })
  return { ok: true }
})
