import { createError, readBody } from 'h3'
import { requireUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { MAX_EXTERNAL_VERIFICATIONS, requireVerifiedIdentity } from '~/server/utils/wallet-statements'

/**
 * Option C: an external party (KYC-verified or verified badge) checks a statement
 * with its statement ID + verification code. Each code works 3 times; each
 * statement can be externally verified by at most 2 parties.
 */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<{ statementCode?: string, code?: string }>(event)
  const statementCode = String(body?.statementCode ?? '').trim().toUpperCase()
  const codeText = String(body?.code ?? '').trim().toUpperCase()
  if (!/^[A-Z0-9]{6,24}$/.test(statementCode) || !codeText) throw createError({ statusCode: 400, statusMessage: 'Enter the statement ID and verification code' })
  const { kyc, user: me } = await requireVerifiedIdentity(user.id)
  const db = getServiceClient()

  const { data: st } = await db.from('wallet_statements' as never)
    .select('id, user_id, statement_code, filter, period_start, period_end, holder, totals, rows, created_at').eq('statement_code', statementCode).maybeSingle()
  const statement = st as { id: string, user_id: string } & Record<string, unknown> | null
  const fail = async (reason: string, codeId: string | null = null) => {
    if (statement) await db.from('statement_verifications' as never).insert({ statement_id: statement.id, code_id: codeId, verifier_id: user.id, verifier_name: kyc.legal_name || me?.display_name || me?.username, outcome: 'rejected', reason } as never)
    throw createError({ statusCode: 400, statusMessage: reason })
  }
  if (!statement) throw createError({ statusCode: 404, statusMessage: 'No statement with that ID' })
  if (statement.user_id === user.id) throw createError({ statusCode: 400, statusMessage: 'You cannot verify your own statement' })

  const { data: c } = await db.from('statement_verification_codes' as never)
    .select('id, expires_at, max_uses, uses, is_active').eq('statement_id', statement.id).eq('code', codeText).maybeSingle()
  const code = c as { id: string, expires_at: string, max_uses: number, uses: number, is_active: boolean } | null
  if (!code) return fail('Invalid verification code')
  if (!code.is_active) return fail('This verification code was deactivated', code.id)
  if (new Date(code.expires_at).getTime() <= Date.now()) return fail('This verification code has expired', code.id)
  if (code.uses >= code.max_uses) return fail('This verification code has been used the maximum 3 times', code.id)

  const { data: prior } = await db.from('statement_verifications' as never).select('verifier_id').eq('statement_id', statement.id).eq('outcome', 'verified')
  const verifiers = new Set(((prior ?? []) as unknown as { verifier_id: string }[]).map(p => p.verifier_id))
  if (!verifiers.has(user.id) && verifiers.size >= MAX_EXTERNAL_VERIFICATIONS) {
    return fail(`This statement has already been verified by ${MAX_EXTERNAL_VERIFICATIONS} external parties`, code.id)
  }

  const { data: rec, error: recError } = await db.rpc('record_statement_verification' as never, {
    p_statement: statement.id, p_code: code.id, p_verifier: user.id, p_name: kyc.legal_name || me?.display_name || me?.username || null, p_max_external: MAX_EXTERNAL_VERIFICATIONS
  } as never)
  if (recError) throw createError({ statusCode: 500, statusMessage: 'Could not record verification' })
  const result = rec as unknown as { ok: boolean, reason?: string, uses_left?: number }
  if (!result?.ok) return fail(result?.reason || 'This verification code is no longer valid', code.id)

  const { user_id: _owner, ...publicView } = statement
  return { verified: true, usesLeft: result.uses_left ?? 0, statement: publicView }
})
