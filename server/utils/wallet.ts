import type { H3Event } from 'h3'
import { requireStaff } from '~/server/utils/staff'
import { getServiceClient } from '~/server/utils/supabase-admin'

export interface FeeSettings {
  deposit_fee_pct: number
  gift_fee_pct: number
  withdrawal_fee_pct: number
  withdrawal_tax_pct: number
  p2p_deposit_fee_pct: number
  p2p_withdrawal_fee_pct: number
  pew_usd_rate: number
  min_withdrawal_pew: number
  direct_pew_limit: number
  direct_pew_window_days: number
}

export const DEFAULT_FEES: FeeSettings = {
  deposit_fee_pct: 1.2,
  gift_fee_pct: 5,
  withdrawal_fee_pct: 37,
  withdrawal_tax_pct: 0,
  p2p_deposit_fee_pct: 0,
  p2p_withdrawal_fee_pct: 0,
  pew_usd_rate: 1,
  min_withdrawal_pew: 10,
  direct_pew_limit: 500,
  direct_pew_window_days: 30
}

export const getFeeSettings = async (): Promise<FeeSettings> => {
  const { data } = await getServiceClient()
    .from('platform_configurations')
    .select('config_values')
    .eq('config_key', 'fee_settings')
    .maybeSingle()
  const stored = (data?.config_values ?? {}) as Partial<Record<keyof FeeSettings, number | string>>
  const merged = { ...DEFAULT_FEES }
  for (const key of Object.keys(DEFAULT_FEES) as (keyof FeeSettings)[]) {
    const value = Number(stored[key])
    if (Number.isFinite(value)) merged[key] = value
  }
  return merged
}

/** Withdrawable USD for `pew` earned PEW: the withdrawal fee is taken once, here. Tax applies only to bank/crypto payouts. */
export const payoutUsd = (pew: number, fees: FeeSettings) =>
  Math.floor(pew * (1 - fees.withdrawal_fee_pct / 100) * fees.pew_usd_rate * 100) / 100

export const requireWalletAdmin = async (event: H3Event) => {
  const staff = await requireStaff(event, 'fees')
  return { id: staff.id }
}

export type TxState = 'successful' | 'pending' | 'processing' | 'failed'
export type TxDirection = 'in' | 'out'

export const LEDGER_LABELS: Record<string, { label: string, kind: 'deposit' | 'gift' | 'trade' | 'fee' | 'withdrawal' | 'earning' }> = {
  DEPOSIT: { label: 'Add funds', kind: 'deposit' },
  DEPOSIT_FEE: { label: 'App processing fee', kind: 'fee' },
  GIFT_PURCHASE: { label: 'Gift sent', kind: 'gift' },
  P2P_TIPPING_SENT: { label: 'Gift sent', kind: 'gift' },
  GIFT_RECOVERY_REDEEM: { label: 'Gift received', kind: 'gift' },
  P2P_TIPPING_RECEIVED: { label: 'Gift received', kind: 'gift' },
  GIFT_FEE: { label: 'Gift fee', kind: 'fee' },
  ESCROW_COLLATERAL_LOCK: { label: 'P2P sell (held in escrow)', kind: 'trade' },
  ESCROW_MILESTONE_RELEASE: { label: 'Escrow received', kind: 'trade' },
  ESCROW_DISPUTE_REFUND: { label: 'Escrow refund', kind: 'trade' },
  AD_ENGAGEMENT_REVENUE: { label: 'Monetization', kind: 'earning' },
  WITHDRAWAL: { label: 'Withdrawal', kind: 'withdrawal' },
  WITHDRAWAL_REFUND: { label: 'Withdrawal returned', kind: 'withdrawal' },
  PAGE_TRANSFER_OUT: { label: 'Moved to your Page', kind: 'trade' },
  PAGE_TRANSFER_IN: { label: 'Page funds added', kind: 'trade' },
  PAGE_PAYOUT: { label: 'Page earnings', kind: 'earning' },
  STATEMENT_FEE: { label: 'Account statement', kind: 'fee' },
  STATEMENT_VERIFY_FEE: { label: 'Statement verification', kind: 'fee' },
  KYC_FEE: { label: 'KYC verification fee', kind: 'fee' },
  MEDIA_PURCHASE: { label: 'Movie / music unlock', kind: 'trade' },
  MEDIA_SUBSCRIPTION: { label: 'Movies & Music subscription', kind: 'trade' },
  MEDIA_SALE: { label: 'Movie / music sales', kind: 'earning' }
}

export const DEPOSIT_STATE: Record<string, TxState> = {
  AWAITING_PAYMENT: 'pending',
  PENDING: 'processing',
  SETTLED: 'successful',
  FAILED: 'failed',
  REFUNDED: 'failed'
}

export const DEFAULT_DIRECT_PEW_WARNING = 'Direct withdrawal from PEW balance is limited and may trigger a wallet review.'

export const getDirectPewWarning = async (): Promise<string> => {
  const { data } = await getServiceClient().from('platform_configurations')
    .select('config_values').eq('config_key', 'direct_pew_settings').maybeSingle()
  const w = (data?.config_values as { warning?: unknown } | null)?.warning
  return typeof w === 'string' && w.trim() ? w : DEFAULT_DIRECT_PEW_WARNING
}
