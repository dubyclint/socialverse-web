import { readBody } from 'h3'
import { requireUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { getKyc, getKycSettings } from '~/server/utils/kyc'
import { getDiditConfig } from '~/server/utils/didit'
import { assertFeatureEnabled } from '~/server/utils/mobile-app-config'

/** Starts a Didit hosted KYC session for the caller. Requires the fee in the wallet up front; it is charged when Didit approves. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  await assertFeatureEnabled('fast_kyc')
  const didit = getDiditConfig()
  if (!didit.ready) {
    console.error('[didit] not configured; missing:', didit.missing.join(', '))
    throw createError({ statusCode: 503, statusMessage: 'Fast verification is not set up yet (missing Didit configuration). Use manual verification.' })
  }
  const apiKey = didit.apiKey
  const body = await readBody<{ fullName?: string, acceptTerms?: boolean }>(event)
  if (body?.acceptTerms !== true) throw createError({ statusCode: 400, statusMessage: 'Accept the KYC terms first' })
  const fullName = String(body?.fullName ?? '').trim().replace(/\s+/g, ' ').slice(0, 120)
  if (fullName.split(' ').length < 2) throw createError({ statusCode: 400, statusMessage: 'Enter your full legal name' })

  if ((await getKyc(user.id)).status === 'verified') throw createError({ statusCode: 409, statusMessage: 'You are already KYC verified' })
  const db = getServiceClient()
  const settings = await getKycSettings()
  const { data: wallet } = await db.from('wallets').select('balance').eq('user_id', user.id).eq('currency', 'PEW').maybeSingle()
  // Fast verification is prepaid: the fee must already be in the wallet. Manual KYC allows pay-later.
  if (Number(wallet?.balance ?? 0) < settings.fee_pew) {
    throw createError({ statusCode: 402, statusMessage: `Fast verification needs ${settings.fee_pew} PEW in your wallet. Add funds, or use Manual verification, which lets you pay later.` })
  }

  // Native shells run on capacitor://localhost, so the return URL always uses the public site.
  const origin = String(useRuntimeConfig(event).public.siteUrl || 'https://viorp.com').replace(/\/$/, '')
  const res = await fetch('https://verification.didit.me/v3/session/', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ workflow_id: didit.workflowId, vendor_data: user.id, callback: `${origin}/profile/${user.id}?kyc=done` })
  })
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300)
    console.error('[didit] session create failed', res.status, detail)
    const reason = res.status === 401 || res.status === 403
      ? 'the verification service rejected the API key (check DIDIT_API_KEY)'
      : /credit/i.test(detail)
        ? 'the verification provider account is out of credits'
        : res.status === 400 || res.status === 404
          ? `the verification workflow was not accepted (DIDIT_WORKFLOW_ID ${didit.workflowId.slice(0, 8)}…)`
          : 'the verification service is unavailable'
    // 503, not 502: Cloudflare replaces origin 502 bodies with its own page, hiding this message.
    throw createError({ statusCode: 503, statusMessage: `Could not start verification: ${reason}. Try again later or use manual verification.` })
  }
  const session = await res.json() as { session_id: string, url: string }
  await db.from('kyc_requests' as never).insert({
    user_id: user.id, method: 'didit', status: 'pending', full_name: fullName, didit_session_id: session.session_id,
    fee_pew: settings.fee_pew, pay_later: false
  } as never)
  return { url: session.url, session_id: session.session_id }
})
