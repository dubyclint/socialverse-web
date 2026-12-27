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
  if (!/^https:\/\//i.test(evidence)) throw createError({ statusCode: 400, statusMessage: 'Add an https link to proof that you own the work' })
  const db = getServiceClient()
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString()
  const { data: prior } = await db.from('media_claims' as never).select('id').eq('title_id', t.id).eq('claimant_id', user.id)
    .or(`status.eq.open,created_at.gte.${since}`).limit(1).maybeSingle()
  if (prior) throw createError({ statusCode: 409, statusMessage: 'You already sent a claim for this title in the last 30 days' })
  const { error } = await db.from('media_claims' as never).insert({ title_id: t.id, claimant_id: user.id, reason: reason.slice(0, 2000), evidence_url: evidence || null } as never)
  if (error) throw createError({ statusCode: 500, statusMessage: 'Claim not saved' })
  return { ok: true }
})
