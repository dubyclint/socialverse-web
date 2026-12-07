import { createError, readBody } from 'h3'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { requireWalletAdmin } from '~/server/utils/wallet'
import { toTransparentPng } from '~/server/utils/transparent-image'
import { DEFAULT_STATEMENT_SETTINGS, getStatementSettings, type StatementSettings } from '~/server/utils/wallet-statements'

/** Control dashboard: statement/verification fees and the branding printed on statements. */
export default defineEventHandler(async (event) => {
  await requireWalletAdmin(event)
  const body = await readBody<Partial<Record<keyof StatementSettings, unknown>>>(event)
  const next = await getStatementSettings()
  for (const k of Object.keys(DEFAULT_STATEMENT_SETTINGS) as (keyof StatementSettings)[]) {
    const v = body?.[k]
    if (v === undefined) continue
    if (typeof DEFAULT_STATEMENT_SETTINGS[k] === 'number') {
      const n = Number(v)
      if (!Number.isFinite(n) || n < 0 || n > 100000) throw createError({ statusCode: 400, statusMessage: `${k} must be between 0 and 100000` })
      ;(next[k] as number) = n
    } else if (k === 'branches') {
      next.branches = (Array.isArray(v) ? v : String(v).split('\n')).map(x => String(x).trim()).filter(Boolean).slice(0, 20)
    } else {
      (next[k] as string) = String(v).slice(0, 500)
    }
  }
  for (const k of ['signature_url', 'stamp_url'] as const) {
    if (next[k] && /^https:\/\//.test(next[k])) next[k] = await toTransparentPng(next[k])
  }
  const { error } = await getServiceClient().from('platform_configurations')
    .upsert({ config_key: 'statement_settings', config_values: next } as never, { onConflict: 'config_key' })
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return next
})
