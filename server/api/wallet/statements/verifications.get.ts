import { requireUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'

/** Option D: verification queue — statements I verified and checks on my statements (last 6 months). */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const db = getServiceClient()
  const since = new Date(Date.now() - 183 * 86_400_000).toISOString()
  const { data: mine } = await db.from('wallet_statements' as never).select('id, statement_code').eq('user_id', user.id)
  const myStatements = (mine ?? []) as unknown as { id: string, statement_code: string }[]
  const codeById = new Map(myStatements.map(s => [s.id, s.statement_code]))
  const [{ data: byMe }, { data: onMine }] = await Promise.all([
    db.from('statement_verifications' as never).select('id, statement_id, outcome, reason, created_at, wallet_statements(statement_code, period_start, period_end, holder, totals)')
      .eq('verifier_id', user.id).gte('created_at', since).order('created_at', { ascending: false }).limit(200),
    myStatements.length
      ? db.from('statement_verifications' as never).select('id, statement_id, verifier_name, outcome, reason, created_at')
          .in('statement_id', [...codeById.keys()]).gte('created_at', since).order('created_at', { ascending: false }).limit(200)
      : Promise.resolve({ data: [] })
  ])
  return {
    // Failed checks never reveal statement contents.
    verifiedByMe: ((byMe ?? []) as unknown as { outcome: string, wallet_statements?: unknown }[]).map(v => (v.outcome === 'verified' ? v : { ...v, wallet_statements: null })),
    checksOnMine: ((onMine ?? []) as unknown as { statement_id: string }[]).map(v => ({ ...v, statement_code: codeById.get(v.statement_id) }))
  }
})
