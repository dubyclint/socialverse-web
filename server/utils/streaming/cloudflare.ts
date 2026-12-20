type Headers = Record<string, string>

export interface CloudflareStreamCredentials {
  accountId: string
  headers: Headers
  source: string
}

/** One line per Cloudflare variable: what it looks like and whether Cloudflare accepted it (never the value). */
export interface CloudflareCheck { variable: string, result: string }

const API = 'https://api.cloudflare.com/client/v4'
const ACCOUNT_ID = /^[0-9a-f]{32}$/i
let cached: { key: string, at: number, creds: CloudflareStreamCredentials | null, checks: CloudflareCheck[] } | null = null

/** Cloudflare's JSON error message, without leaking request headers. */
export const cloudflareErrorMessage = (err: unknown): string => {
  const data = (err as { data?: { errors?: { message?: string }[] } })?.data
  return data?.errors?.[0]?.message || (err instanceof Error ? err.message : 'Cloudflare request failed')
}

/** Env values pasted from dashboards often carry quotes, spaces, newlines or a "Bearer " prefix. */
const clean = (raw: string | undefined): string =>
  String(raw ?? '').trim().replace(/^['"`]+|['"`]+$/g, '').replace(/^Bearer\s+/i, '').replace(/\s+/g, '')

const TOKEN_VARS = ['CLOUDFLARE_STREAM_TOKEN', 'CLOUDFLARE_ACCOUNT_API_TOKEN', 'CLOUDFLARE_API_TOKEN'] as const
const EMAIL_VARS = ['CLOUDFLARE_EMAIL', 'CLOUDFLARE_ACCOUNT_EMAIL', 'CLOUDFLARE_API_EMAIL'] as const

const shape = (v: string): string => {
  if (ACCOUNT_ID.test(v)) return 'looks like an Account ID (32 hex characters), not a token'
  if (v.startsWith('cfk_')) return 'looks like a Global API Key (cfk_…)'
  if (/^cf[ua]t_/.test(v)) return 'looks like an API token'
  if (/^[0-9a-f]{64}$/i.test(v)) return 'looks like a Realtime/TURN key token (64 hex), which cannot manage Stream'
  return v.length >= 37 ? 'looks like an API token' : `unexpected format (${v.length} characters)`
}

/** Stream access that can actually publish: list, then create and delete a throwaway live input. */
const tryStream = async (accountId: string, headers: Headers): Promise<string | null> => {
  const base = `${API}/accounts/${accountId}/stream/live_inputs`
  try {
    await $fetch(base, { headers, query: { per_page: 1 } })
  } catch (err) {
    return cloudflareErrorMessage(err)
  }
  try {
    const res = await $fetch<CloudflareResponse>(base, { method: 'POST', headers, body: { meta: { name: 'viorp-permission-check' } } })
    if (res.result?.uid) await $fetch(`${base}/${res.result.uid}`, { method: 'DELETE', headers }).catch(() => undefined)
    return null
  } catch (err) {
    return `can read Stream but cannot create live inputs (needs Stream → Edit): ${cloudflareErrorMessage(err)}`
  }
}

const accountsFor = async (headers: Headers): Promise<string[]> => {
  const res = await $fetch<{ result?: { id: string }[] }>(`${API}/accounts`, { headers, query: { per_page: 20 } }).catch(() => null)
  return (res?.result ?? []).map(a => a.id)
}

/**
 * Tries every Cloudflare credential set in the environment (read at request time, because Northflank
 * injects secrets into the running container) and returns the first that can use Stream live inputs.
 * Values are cleaned of quotes/whitespace/"Bearer ", and a 32-hex value in a token variable is used as
 * the Account ID instead, since that is the most common paste mistake.
 */
export const resolveCloudflareStream = async (force = false): Promise<{ creds: CloudflareStreamCredentials | null, checks: CloudflareCheck[] }> => {
  const env = process.env
  const cfg = useRuntimeConfig() as { cloudflareAccountId?: string, cloudflareStreamToken?: string }
  const vars: Record<string, string> = {}
  for (const k of [...TOKEN_VARS, ...EMAIL_VARS, 'CLOUDFLARE_GLOBAL_API_KEY', 'CLOUDFLARE_ACCOUNT_ID']) {
    const v = clean(env[k])
    if (v) vars[k] = v
  }
  if (!vars.CLOUDFLARE_STREAM_TOKEN && cfg.cloudflareStreamToken) vars.CLOUDFLARE_STREAM_TOKEN = clean(cfg.cloudflareStreamToken)
  if (!vars.CLOUDFLARE_ACCOUNT_ID && cfg.cloudflareAccountId) vars.CLOUDFLARE_ACCOUNT_ID = clean(cfg.cloudflareAccountId)

  const key = JSON.stringify(vars)
  if (!force && cached?.key === key && Date.now() - cached.at < (cached.creds ? 600_000 : 60_000)) return cached
  const checks: CloudflareCheck[] = []

  const accountIds = new Set<string>()
  if (vars.CLOUDFLARE_ACCOUNT_ID) {
    if (ACCOUNT_ID.test(vars.CLOUDFLARE_ACCOUNT_ID)) accountIds.add(vars.CLOUDFLARE_ACCOUNT_ID.toLowerCase())
    else checks.push({ variable: 'CLOUDFLARE_ACCOUNT_ID', result: `not an Account ID: ${shape(vars.CLOUDFLARE_ACCOUNT_ID)}` })
  }
  const candidates: { source: string, headers: Headers }[] = []
  for (const k of TOKEN_VARS) {
    const v = vars[k]
    if (!v) continue
    if (ACCOUNT_ID.test(v)) {
      accountIds.add(v.toLowerCase())
      checks.push({ variable: k, result: 'contains an Account ID, not a token; used as the Account ID' })
    } else if (v.startsWith('cfk_')) {
      checks.push({ variable: k, result: 'contains a Global API Key; tried with CLOUDFLARE_EMAIL' })
      if (!vars.CLOUDFLARE_GLOBAL_API_KEY) vars.CLOUDFLARE_GLOBAL_API_KEY = v
    } else {
      candidates.push({ source: k, headers: { Authorization: `Bearer ${v}` } })
    }
  }
  const email = EMAIL_VARS.map(k => vars[k]).find(Boolean)
  if (vars.CLOUDFLARE_GLOBAL_API_KEY) {
    if (email) candidates.push({ source: 'CLOUDFLARE_GLOBAL_API_KEY + CLOUDFLARE_EMAIL', headers: { 'X-Auth-Email': email, 'X-Auth-Key': vars.CLOUDFLARE_GLOBAL_API_KEY } })
    else checks.push({ variable: 'CLOUDFLARE_GLOBAL_API_KEY', result: `${shape(vars.CLOUDFLARE_GLOBAL_API_KEY)}; it only works together with CLOUDFLARE_EMAIL (your Cloudflare login email), which is not set` })
  }

  // Every credential is checked so the report is complete; one that works on the configured
  // CLOUDFLARE_ACCOUNT_ID beats one that only works on an account it discovered by itself.
  let creds: CloudflareStreamCredentials | null = null
  let credsExplicit = false
  for (const c of candidates) {
    const discovered = (await accountsFor(c.headers)).filter(id => !accountIds.has(id))
    const ids = [...accountIds, ...discovered]
    if (!ids.length) {
      checks.push({ variable: c.source, result: `${shape(c.source.startsWith('CLOUDFLARE_GLOBAL') ? 'cfk_' : vars[c.source] ?? '')}; Cloudflare rejected it or it cannot see any account (set CLOUDFLARE_ACCOUNT_ID)` })
      continue
    }
    let found: string | null = null
    let last = ''
    for (const id of ids) {
      const err = await tryStream(id, c.headers)
      if (!err) { found = id; break }
      last = err
    }
    if (!found) {
      checks.push({ variable: c.source, result: `rejected by Cloudflare Stream: ${last}` })
      continue
    }
    const explicit = accountIds.has(found)
    checks.push({ variable: c.source, result: explicit || !accountIds.size ? 'works with Cloudflare Stream' : 'works with Cloudflare Stream, but only on a different account than CLOUDFLARE_ACCOUNT_ID' })
    if (!creds || (explicit && !credsExplicit)) {
      creds = { accountId: found, headers: c.headers, source: c.source }
      credsExplicit = explicit
    }
  }
  if (!candidates.length && !checks.length) checks.push({ variable: 'CLOUDFLARE_STREAM_TOKEN', result: 'not set' })

  cached = { key, at: Date.now(), creds, checks }
  return cached
}

export const cloudflareStreamCredentials = async (): Promise<CloudflareStreamCredentials | null> =>
  (await resolveCloudflareStream()).creds

/** Confirms the credentials can use Stream live inputs, with a per-variable report. */
export const verifyCloudflareStream = async (force = false): Promise<{ ok: boolean, message: string, checks: CloudflareCheck[] }> => {
  const { creds, checks } = await resolveCloudflareStream(force)
  if (creds) return { ok: true, message: `Cloudflare Stream ready (${creds.source})`, checks }
  return {
    ok: false,
    message: 'No Cloudflare credential could use Stream. Set CLOUDFLARE_STREAM_TOKEN to an API token with Account → Stream → Edit, and CLOUDFLARE_ACCOUNT_ID to your Account ID. Stream must be subscribed on that account.',
    checks
  }
}

interface CloudflareLiveInput {
  uid: string
  webRTC?: { url: string }
  webRTCPlayback?: { url: string }
}

interface CloudflareResponse {
  success: boolean
  errors?: { message: string }[]
  result?: CloudflareLiveInput
}

export interface LiveInput {
  inputId: string
  ingestUrl: string
  playbackUrl: string
}

/**
 * Creates a Cloudflare Stream live input, which returns the WHIP ingest and
 * WHEP playback endpoints the browser talks to directly. Cloudflare fans the
 * stream out from there, so audience size is bounded by their edge, not by the
 * broadcaster's uplink.
 */
export const createCloudflareLiveInput = async (
  creds: CloudflareStreamCredentials,
  name: string
): Promise<LiveInput> => {
  const response = await $fetch<CloudflareResponse>(
    `${API}/accounts/${creds.accountId}/stream/live_inputs`,
    {
      method: 'POST',
      headers: creds.headers,
      body: {
        meta: { name },
        recording: { mode: 'automatic', requireSignedURLs: false }
      }
    }
  )

  const input = response.result
  if (!response.success || !input?.webRTC?.url || !input.webRTCPlayback?.url) {
    throw new Error(response.errors?.[0]?.message || 'Cloudflare did not return a WebRTC live input')
  }

  return {
    inputId: input.uid,
    ingestUrl: input.webRTC.url,
    playbackUrl: input.webRTCPlayback.url
  }
}

export const deleteCloudflareLiveInput = async (
  creds: CloudflareStreamCredentials,
  inputId: string
): Promise<void> => {
  await $fetch(
    `${API}/accounts/${creds.accountId}/stream/live_inputs/${inputId}`,
    { method: 'DELETE', headers: creds.headers }
  )
}
