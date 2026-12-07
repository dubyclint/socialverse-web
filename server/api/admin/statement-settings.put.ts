import { createError, readBody } from 'h3'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { requireWalletAdmin } from '~/server/utils/wallet'
import { inkSignature, toTransparentPng } from '~/server/utils/transparent-image'
import { DEFAULT_STATEMENT_SETTINGS, getStatementSettings, type StatementSettings } from '~/server/utils/wallet-statements'

/** Control dashboard: statement/verification fees and the branding printed on statements. */
export default defineEventHandler(async (event) => {
  await requireWalletAdmin(event)
  const body = await readBody<Partial<Record<keyof StatementSettings, unknown>>>(event)
  const prev = await getStatementSettings()
  const next = { ...prev }
  for (const k of Object.keys(DEFAULT_STATEMENT_SETTINGS) as (keyof StatementSettings)[]) {
    const v = body?.[k]
    if (v === undefined || k === 'signature_source_url') continue
    if (k === 'signature_ink') {
      if (!/^#[0-9a-f]{6}$/i.test(String(v))) throw createError({ statusCode: 400, statusMessage: 'Ink colour must be a hex colour like #1f3c99' })
      next.signature_ink = String(v).toLowerCase()
      continue
    }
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
  if (next.stamp_url && /^https:\/\//.test(next.stamp_url)) next.stamp_url = await toTransparentPng(next.stamp_url)
  // The coloured signature is regenerated from its uncoloured source, so changing ink never degrades it.
  if (!next.signature_url) next.signature_source_url = ''
  else if (/^https:\/\//.test(next.signature_url)) {
    const unchanged = next.signature_url === prev.signature_url && prev.signature_source_url
    if (!unchanged) next.signature_source_url = await toTransparentPng(next.signature_url)
    if (!unchanged || next.signature_ink !== prev.signature_ink) next.signature_url = await inkSignature(next.signature_source_url, next.signature_ink)
  }
  const { error } = await getServiceClient().from('platform_configurations')
    .upsert({ config_key: 'statement_settings', config_values: next } as never, { onConflict: 'config_key' })
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return next
})
