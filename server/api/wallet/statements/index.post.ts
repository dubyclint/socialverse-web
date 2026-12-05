import { createError, readBody } from 'h3'
import { requireUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { getFeeSettings } from '~/server/utils/wallet'
import {
  buildStatementRows, chargeFee, getStatementSettings, holderSnapshot, MAX_STATEMENT_DAYS, newCode, requireVerifiedIdentity, STATEMENT_FILTERS, type StatementFilter
} from '~/server/utils/wallet-statements'

const DAY = 86_400_000

/** Option A: request a paid account statement for a filter and date range (max 7 years). */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<{ filter?: string, start?: string, end?: string, format?: string }>(event)
  const filter = (STATEMENT_FILTERS as readonly string[]).includes(String(body?.filter)) ? body!.filter as StatementFilter : 'all'
  const format = body?.format === 'word' ? 'word' : 'pdf'
  const iso = /^\d{4}-\d{2}-\d{2}$/
  if (!iso.test(String(body?.start)) || !iso.test(String(body?.end))) throw createError({ statusCode: 400, statusMessage: 'Choose a start and end date' })
  const start = new Date(`${body!.start}T00:00:00Z`).getTime()
  const end = new Date(`${body!.end}T00:00:00Z`).getTime()
  if (!(start <= end)) throw createError({ statusCode: 400, statusMessage: 'Start date must be before end date' })
  if (end > Date.now() + DAY) throw createError({ statusCode: 400, statusMessage: 'End date cannot be in the future' })
  if ((end - start) / DAY > MAX_STATEMENT_DAYS) throw createError({ statusCode: 400, statusMessage: 'A statement can cover at most 7 years' })
  if (start < Date.now() - (MAX_STATEMENT_DAYS + 1) * DAY) throw createError({ statusCode: 400, statusMessage: 'History is kept for 7 years' })

  await requireVerifiedIdentity(user.id)
  const settings = await getStatementSettings()
  const [{ rows, totals }, holder] = await Promise.all([
    buildStatementRows(user.id, filter, body!.start!, body!.end!),
    holderSnapshot(user.id)
  ])
  const db = getServiceClient()
  const { data: wallet } = await db.from('wallets').select('balance').eq('user_id', user.id).maybeSingle()
  if (Number(wallet?.balance ?? 0) < settings.statement_fee_pew) {
    throw createError({ statusCode: 402, statusMessage: `A statement costs ${settings.statement_fee_pew} PEW` })
  }

  let inserted: { id: string, statement_code: string } | null = null
  for (let i = 0; i < 4 && !inserted; i++) {
    const { data, error } = await db.from('wallet_statements' as never).insert({
      statement_code: newCode(12), user_id: user.id, filter, period_start: body!.start, period_end: body!.end, format,
      fee_pew: settings.statement_fee_pew, holder, totals, rows,
      issued_by: { pew_usd_rate: (await getFeeSettings()).pew_usd_rate, name: settings.signatory_name, position: settings.signatory_position, signature_url: settings.signature_url, stamp_url: settings.stamp_url }
    } as never).select('id, statement_code').single()
    if (!error) inserted = data as unknown as { id: string, statement_code: string }
    else if (!/duplicate|unique/i.test(error.message)) throw createError({ statusCode: 500, statusMessage: error.message })
  }
  if (!inserted) throw createError({ statusCode: 500, statusMessage: 'Could not allocate a statement ID' })
  try {
    await chargeFee(user.id, settings.statement_fee_pew, 'STATEMENT_FEE', inserted.id, { statement_code: inserted.statement_code })
  } catch (e) {
    await db.from('wallet_statements' as never).delete().eq('id', inserted.id)
    throw e
  }
  return { id: inserted.id, statement_code: inserted.statement_code, totals, lines: rows.length }
})
