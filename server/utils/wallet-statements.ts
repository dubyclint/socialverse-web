import { randomBytes } from 'node:crypto'
import { createError } from 'h3'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { getKyc } from '~/server/utils/kyc'
import { LEDGER_LABELS } from '~/server/utils/wallet'

export interface StatementSettings {
  statement_fee_pew: number
  verify_code_fee_pew: number
  extend_fee_pew: number
  company_name: string
  hq_address: string
  hq_contact: string
  hq_phone: string
  hq_email: string
  branches: string[]
  signatory_name: string
  signatory_position: string
  signature_url: string
  /** Pen colour the signature is drawn in on statements. */
  signature_ink: string
  /** Uncoloured transparent signature that `signature_url` is recoloured from (server-managed). */
  signature_source_url: string
  stamp_url: string
  logo_url: string
}

export const DEFAULT_STATEMENT_SETTINGS: StatementSettings = {
  statement_fee_pew: 1,
  verify_code_fee_pew: 2,
  extend_fee_pew: 1,
  company_name: 'Viorp',
  hq_address: '',
  hq_contact: '',
  hq_phone: '',
  hq_email: 'support@viorp.com',
  branches: [],
  signatory_name: '',
  signatory_position: '',
  signature_url: '',
  signature_ink: '#1f3c99',
  signature_source_url: '',
  stamp_url: '',
  logo_url: '/logo.svg'
}

export const STATEMENT_FILTERS = ['all', 'gifts', 'gifts_profile', 'gifts_post', 'gifts_veep', 'gifts_chat', 'gifts_stream', 'deposits', 'withdrawals'] as const
export type StatementFilter = typeof STATEMENT_FILTERS[number]
export const MAX_STATEMENT_DAYS = 2557 // 7 years
export const MAX_EXTERNAL_VERIFICATIONS = 2
export const CODE_MIN_MS = 60_000
export const CODE_MAX_MS = 24 * 30 * 86_400_000 // 24 months
export const CODE_DEFAULT_MS = 30 * 86_400_000

export const getStatementSettings = async (): Promise<StatementSettings> => {
  const { data } = await getServiceClient().from('platform_configurations')
    .select('config_values').eq('config_key', 'statement_settings').maybeSingle()
  const v = (data?.config_values ?? {}) as Partial<StatementSettings>
  const out = { ...DEFAULT_STATEMENT_SETTINGS }
  for (const k of Object.keys(out) as (keyof StatementSettings)[]) {
    const val = v[k]
    if (val === undefined || val === null) continue
    if (typeof out[k] === 'number') { const n = Number(val); if (Number.isFinite(n) && n >= 0) (out[k] as number) = n }
    else if (Array.isArray(out[k])) { if (Array.isArray(val)) (out[k] as string[]) = val.map(String).filter(Boolean).slice(0, 20) }
    else if (typeof val === 'string') (out[k] as string) = val
  }
  return out
}

const ALNUM = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
/** Unambiguous uppercase alphanumeric code (6–24 chars). */
export const newCode = (length = 12): string => {
  const n = Math.min(24, Math.max(6, length))
  return Array.from(randomBytes(n), b => ALNUM[b % ALNUM.length]).join('')
}

/** KYC-verified accounts or verified-badge holders only. */
export const requireVerifiedIdentity = async (userId: string) => {
  const [kyc, { data: u }] = await Promise.all([
    getKyc(userId),
    getServiceClient().from('user').select('verified_type, username, display_name').eq('user_id', userId).maybeSingle()
  ])
  const badge = (u as { verified_type?: string | null } | null)?.verified_type
  if (kyc.status !== 'verified' && !badge) {
    throw createError({ statusCode: 403, statusMessage: 'Complete KYC or hold a verified badge to use statement verification.' })
  }
  return { kyc, user: u as { username?: string, display_name?: string | null } | null }
}

export const chargeFee = async (userId: string, amount: number, type: 'STATEMENT_FEE' | 'STATEMENT_VERIFY_FEE', reference: string, meta: Record<string, unknown>) => {
  if (amount <= 0) return
  const { error } = await getServiceClient().rpc('charge_wallet_fee' as never, {
    p_user: userId, p_amount: amount, p_type: type, p_reference: reference, p_meta: meta
  } as never)
  if (error) throw createError({ statusCode: /insufficient/i.test(error.message) ? 402 : 500, statusMessage: error.message })
}

interface LedgerRow { id: string, amount: number | string, transaction_type: string, counterpart_id: string | null, metadata: Record<string, unknown> | null, created_at: string }

const giftSource = (meta: Record<string, unknown> | null): string => {
  if (meta?.stream_id) return 'stream'
  if (meta?.chat_room_id || meta?.chat_id) return 'chat'
  if (meta?.veep_id) return 'veep'
  if (meta?.post_id) return 'post'
  const s = String(meta?.source ?? meta?.surface ?? meta?.context ?? meta?.target_type ?? '').toLowerCase()
  if (s.includes('veep')) return 'veep'
  if (s.includes('stream') || s.includes('live')) return 'stream'
  if (s.includes('chat') || s.includes('dm')) return 'chat'
  if (s.includes('post')) return 'post'
  if (s.includes('profile') || s.includes('user')) return 'profile'
  return 'other'
}

const matches = (filter: StatementFilter, kind: string, source: string) => {
  if (filter === 'all') return true
  if (filter === 'deposits') return kind === 'deposit'
  if (filter === 'withdrawals') return kind === 'withdrawal'
  if (kind !== 'gift') return false
  return filter === 'gifts' || filter === `gifts_${source}`
}

/** Ledger lines (live + archived, so deleted accounts keep 7 years of history) for a period. */
export const buildStatementRows = async (userId: string, filter: StatementFilter, start: string, end: string) => {
  const db = getServiceClient()
  const from = `${start}T00:00:00Z`
  const to = `${end}T23:59:59.999Z`
  // PostgREST caps each response (1000 rows by default), so page through the whole period.
  const readAll = async (table: string) => {
    const out: LedgerRow[] = []
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await db.from(table as never).select('id, amount, transaction_type, counterpart_id, metadata, created_at')
        .eq('wallet_id', userId).gte('created_at', from).lte('created_at', to).order('created_at').order('id').range(offset, offset + 999)
      if (error) throw createError({ statusCode: 500, statusMessage: 'Could not read wallet history' })
      const page = (data ?? []) as unknown as LedgerRow[]
      out.push(...page)
      if (page.length < 1000) return out
    }
  }
  // Everything booked before the period gives the opening balance.
  const sumBefore = async (table: string) => {
    const out = new Map<string, number>()
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await db.from(table as never).select('id, amount')
        .eq('wallet_id', userId).lt('created_at', from).order('id').range(offset, offset + 999)
      if (error) throw createError({ statusCode: 500, statusMessage: 'Could not read wallet history' })
      const page = (data ?? []) as unknown as { id: string, amount: number | string }[]
      for (const r of page) out.set(r.id, Number(r.amount))
      if (page.length < 1000) return out
    }
  }
  // kyc_approve debits the wallet but records the fee only in `transactions`, not the ledger.
  const kycFees = async () => {
    const { data, error } = await db.from('transactions' as never).select('id, amount, metadata, created_at')
      .eq('user_id', userId).not('metadata->kyc_request', 'is', null).lte('created_at', to).order('created_at')
    if (error) throw createError({ statusCode: 500, statusMessage: 'Could not read wallet history' })
    return ((data ?? []) as unknown as { id: string, amount: number | string, metadata: Record<string, unknown> | null, created_at: string }[])
      .map(t => ({ id: t.id, amount: -Math.abs(Number(t.amount)), transaction_type: 'KYC_FEE', counterpart_id: null, metadata: t.metadata, created_at: t.created_at }) as LedgerRow)
  }
  const [live, archived, beforeLive, beforeArchived, kyc] = await Promise.all([
    readAll('wallet_ledger'), readAll('wallet_ledger_archive'), sumBefore('wallet_ledger'), sumBefore('wallet_ledger_archive'), kycFees()
  ])
  const fromMs = Date.parse(from)
  for (const k of kyc) if (Date.parse(k.created_at) < fromMs) beforeLive.set(k.id, Number(k.amount))
  const all = new Map<string, LedgerRow>()
  for (const r of [...live, ...archived, ...kyc.filter(k => Date.parse(k.created_at) >= fromMs)]) all.set(r.id, r)
  const rows = [...all.values()].sort((a, b) => a.created_at.localeCompare(b.created_at))
  const round = (n: number) => Math.round(n * 1e8) / 1e8
  // Balances cover every transaction, even when the listed lines are filtered, so opening + all activity = closing.
  const opening = round([...new Map([...beforeLive, ...beforeArchived]).values()].reduce((a, b) => a + b, 0))
  const closing = round(opening + rows.reduce((a, r) => a + Number(r.amount), 0))
  const ids = [...new Set(rows.map(r => r.counterpart_id).filter((x): x is string => !!x))]
  const { data: people } = ids.length ? await db.from('user').select('user_id, username').in('user_id', ids.slice(0, 1000)) : { data: [] }
  const names = new Map((people ?? []).map(p => [p.user_id, p.username]))

  const out: { date: string, description: string, kind: string, source: string | null, counterpart: string | null, credit: number, debit: number, reference: string }[] = []
  let credit = 0; let debit = 0
  for (const r of rows) {
    const label = LEDGER_LABELS[r.transaction_type] ?? { label: r.transaction_type.replace(/_/g, ' ').toLowerCase(), kind: 'trade' }
    const source = label.kind === 'gift' ? giftSource(r.metadata) : null
    if (!matches(filter, label.kind, source ?? '')) continue
    const amt = Number(r.amount)
    if (amt >= 0) credit += amt; else debit += -amt
    out.push({
      date: r.created_at,
      description: label.label + (source && source !== 'other' ? ` (${source})` : ''),
      kind: label.kind,
      source,
      counterpart: r.counterpart_id ? `@${names.get(r.counterpart_id) ?? 'deleted'}` : null,
      credit: amt >= 0 ? amt : 0,
      debit: amt < 0 ? -amt : 0,
      reference: r.id.slice(0, 8).toUpperCase()
    })
  }
  return { rows: out, totals: { opening_balance: opening, credit, debit, net: credit - debit, closing_balance: closing, count: out.length } }
}

/** Holder snapshot: KYC legal name and address (latest approved KYC request). */
export const holderSnapshot = async (userId: string) => {
  const db = getServiceClient()
  const [kyc, { data: req }, { data: u }] = await Promise.all([
    getKyc(userId),
    db.from('kyc_requests' as never).select('full_name, residence').eq('user_id', userId).eq('status', 'approved').order('created_at', { ascending: false }).limit(1).maybeSingle(),
    db.from('user').select('username, display_name, email').eq('user_id', userId).maybeSingle()
  ])
  const r = req as { full_name?: string, residence?: string } | null
  const user = u as { username?: string, display_name?: string | null, email?: string | null } | null
  return {
    name: kyc.legal_name || r?.full_name || user?.display_name || user?.username || 'Account holder',
    username: user?.username ?? null,
    address: r?.residence ?? null,
    email: user?.email ?? null,
    kyc_status: kyc.status
  }
}
