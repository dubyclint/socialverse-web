import { requireUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { getStatementSettings, MAX_EXTERNAL_VERIFICATIONS } from '~/server/utils/wallet-statements'

/** My statements, their verification codes and the current fees. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const db = getServiceClient()
  const [settings, { data: statements }] = await Promise.all([
    getStatementSettings(),
    db.from('wallet_statements' as never)
      .select('id, statement_code, filter, period_start, period_end, format, fee_pew, totals, created_at')
      .eq('user_id', user.id).order('created_at', { ascending: false }).limit(100)
  ])
  const list = (statements ?? []) as unknown as { id: string }[]
  const ids = list.map(s => s.id)
  const [{ data: codes }, { data: checks }] = ids.length
    ? await Promise.all([
        db.from('statement_verification_codes' as never).select('id, statement_id, code, expires_at, max_uses, uses, is_active, created_at').in('statement_id', ids),
        db.from('statement_verifications' as never).select('id, statement_id, verifier_name, outcome, created_at').in('statement_id', ids)
      ])
    : [{ data: [] }, { data: [] }]
  return {
    fees: { statement: settings.statement_fee_pew, verify_code: settings.verify_code_fee_pew, extend: settings.extend_fee_pew },
    maxExternalVerifications: MAX_EXTERNAL_VERIFICATIONS,
    statements: list.map(s => ({
      ...s,
      codes: ((codes ?? []) as unknown as { statement_id: string }[]).filter(c => c.statement_id === s.id),
      verifications: ((checks ?? []) as unknown as { statement_id: string }[]).filter(c => c.statement_id === s.id)
    }))
  }
})
