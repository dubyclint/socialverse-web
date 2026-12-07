type Headers = Record<string, string>

export interface CloudflareStreamCredentials {
  accountId: string
  headers: Headers
  source: string
}

const API = 'https://api.cloudflare.com/client/v4'
let discoveredAccount: { key: string, id: string } | null = null

/** Cloudflare's JSON error message, without leaking request headers. */
export const cloudflareErrorMessage = (err: unknown): string => {
  const data = (err as { data?: { errors?: { message?: string }[] } })?.data
  return data?.errors?.[0]?.message || (err instanceof Error ? err.message : 'Cloudflare request failed')
}

/**
 * Stream credentials read at request time (runtimeConfig is captured at build
 * time, while Northflank only injects secrets into the running container).
 * Accepts the account-owned API token or a Stream token; the Global API Key
 * also works when paired with the account email. The account ID is discovered
 * from the token when it is not set explicitly.
 */
export const cloudflareStreamCredentials = async (): Promise<CloudflareStreamCredentials | null> => {
  const env = process.env
  const cfg = useRuntimeConfig() as { cloudflareAccountId?: string, cloudflareStreamToken?: string }
  const token = env.CLOUDFLARE_STREAM_TOKEN || env.CLOUDFLARE_ACCOUNT_API_TOKEN || env.CLOUDFLARE_API_TOKEN || cfg.cloudflareStreamToken
  const email = env.CLOUDFLARE_EMAIL || env.CLOUDFLARE_ACCOUNT_EMAIL || env.CLOUDFLARE_API_EMAIL
  const globalKey = env.CLOUDFLARE_GLOBAL_API_KEY
  let headers: Headers
  let source: string
  if (token) {
    headers = { Authorization: `Bearer ${token}` }
    source = env.CLOUDFLARE_STREAM_TOKEN ? 'CLOUDFLARE_STREAM_TOKEN' : env.CLOUDFLARE_ACCOUNT_API_TOKEN ? 'CLOUDFLARE_ACCOUNT_API_TOKEN' : 'CLOUDFLARE_API_TOKEN'
  } else if (globalKey && email) {
    headers = { 'X-Auth-Email': email, 'X-Auth-Key': globalKey }
    source = 'CLOUDFLARE_GLOBAL_API_KEY'
  } else return null

  let accountId = env.CLOUDFLARE_ACCOUNT_ID || cfg.cloudflareAccountId || ''
  if (!accountId) {
    const key = JSON.stringify(headers)
    if (discoveredAccount?.key === key) accountId = discoveredAccount.id
    else {
      const res = await $fetch<{ result?: { id: string }[] }>(`${API}/accounts`, { headers, query: { per_page: 5 } }).catch(() => null)
      accountId = res?.result?.[0]?.id ?? ''
      if (accountId) discoveredAccount = { key, id: accountId }
    }
  }
  return accountId ? { accountId, headers, source } : null
}

/** Confirms the credentials can use Stream live inputs. */
export const verifyCloudflareStream = async (): Promise<{ ok: boolean, message: string }> => {
  const env = process.env
  const creds = await cloudflareStreamCredentials().catch(() => null)
  if (!creds) {
    const hasAuth = env.CLOUDFLARE_STREAM_TOKEN || env.CLOUDFLARE_ACCOUNT_API_TOKEN || env.CLOUDFLARE_API_TOKEN || env.CLOUDFLARE_GLOBAL_API_KEY
    if (env.CLOUDFLARE_GLOBAL_API_KEY && !(env.CLOUDFLARE_STREAM_TOKEN || env.CLOUDFLARE_ACCOUNT_API_TOKEN || env.CLOUDFLARE_API_TOKEN) && !env.CLOUDFLARE_EMAIL) {
      return { ok: false, message: 'CLOUDFLARE_GLOBAL_API_KEY needs CLOUDFLARE_EMAIL (the Cloudflare login email), or set CLOUDFLARE_ACCOUNT_API_TOKEN with Stream: Edit.' }
    }
    return { ok: false, message: hasAuth ? 'Cloudflare account ID not found: set CLOUDFLARE_ACCOUNT_ID, or give the token Account Settings: Read.' : 'Cloudflare Stream credentials are not set (CLOUDFLARE_ACCOUNT_API_TOKEN with Stream: Edit).' }
  }
  try {
    await $fetch(`${API}/accounts/${creds.accountId}/stream/live_inputs`, { headers: creds.headers, query: { per_page: 1 } })
    return { ok: true, message: `Cloudflare Stream ready (${creds.source})` }
  } catch (err) {
    return { ok: false, message: `Cloudflare rejected ${creds.source}: ${cloudflareErrorMessage(err)}. The token needs Account → Stream → Edit and an active Stream subscription.` }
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
