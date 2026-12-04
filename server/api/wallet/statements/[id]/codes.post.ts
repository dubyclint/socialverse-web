import { createError, readBody } from 'h3'
import { requireUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { chargeFee, CODE_DEFAULT_MS, CODE_MAX_MS, CODE_MIN_MS, getStatementSettings, newCode, requireVerifiedIdentity } from '~/server/utils/wallet-statements'

/** Option B: create (2 PEW per 30 days of validity, default 30 days), extend (1 PEW) or deactivate a verification code. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = getRouterParam(event, 'id')!
  const body = await readBody<{ action?: string, codeId?: string, durationMs?: number }>(event)
  const db = getServiceClient()
  const { data: st } = await db.from('wallet_statements' as never).select('id, statement_code, user_id').eq('id', id).maybeSingle()
  const statement = st as { id: string, statement_code: string, user_id: string } | null
  if (!statement || statement.user_id !== user.id) throw createError({ statusCode: 404, statusMessage: 'Statement not found' })
  const duration = body?.durationMs === undefined ? CODE_DEFAULT_MS : Number(body.durationMs)
  const settings = await getStatementSettings()

  if (body?.action === 'create') {
    await requireVerifiedIdentity(user.id)
    if (!(duration >= CODE_MIN_MS && duration <= CODE_MAX_MS)) throw createError({ statusCode: 400, statusMessage: 'Duration must be between 1 minute and 24 months' })
    const fee = settings.verify_code_fee_pew * Math.max(1, Math.ceil(duration / (30 * 86_400_000)))
    const { data, error } = await db.from('statement_verification_codes' as never).insert({
      statement_id: id, user_id: user.id, code: newCode(10), expires_at: new Date(Date.now() + duration).toISOString(), fee_pew: fee
    } as never).select('id, code, expires_at, max_uses, uses, is_active').single()
    if (error) throw createError({ statusCode: 500, statusMessage: error.message })
    const code = data as unknown as { id: string }
    try { await chargeFee(user.id, fee, 'STATEMENT_VERIFY_FEE', code.id, { statement_code: statement.statement_code, op: 'create', duration_ms: duration }) } catch (e) {
      await db.from('statement_verification_codes' as never).delete().eq('id', code.id); throw e
    }
    return data
  }

  const { data: c } = await db.from('statement_verification_codes' as never).select('id, expires_at, is_active, uses, max_uses').eq('id', String(body?.codeId)).eq('statement_id', id).maybeSingle()
  const code = c as { id: string, expires_at: string, is_active: boolean, uses: number, max_uses: number } | null
  if (!code) throw createError({ statusCode: 404, statusMessage: 'Code not found' })

  if (body?.action === 'deactivate') {
    await db.from('statement_verification_codes' as never).update({ is_active: false, updated_at: new Date().toISOString() } as never).eq('id', code.id)
    return { ok: true }
  }
  if (body?.action === 'extend') {
    if (!code.is_active) throw createError({ statusCode: 400, statusMessage: 'This code was deactivated' })
    if (code.uses >= code.max_uses) throw createError({ statusCode: 400, statusMessage: 'This code has been used 3 times; create a new one instead' })
    if (!(duration >= CODE_MIN_MS && duration <= CODE_MAX_MS)) throw createError({ statusCode: 400, statusMessage: 'Extension must be between 1 minute and 24 months' })
    const base = Math.max(Date.now(), new Date(code.expires_at).getTime())
    if (base + duration > Date.now() + CODE_MAX_MS) throw createError({ statusCode: 400, statusMessage: 'A code cannot be valid for more than 24 months from now' })
    await chargeFee(user.id, settings.extend_fee_pew, 'STATEMENT_VERIFY_FEE', code.id, { statement_code: statement.statement_code, op: 'extend' })
    const expires = new Date(base + duration).toISOString()
    await db.from('statement_verification_codes' as never).update({ expires_at: expires, updated_at: new Date().toISOString() } as never).eq('id', code.id)
    return { ok: true, expires_at: expires }
  }
  throw createError({ statusCode: 400, statusMessage: 'Unknown action' })
})
