import { setTimeout as delay } from 'node:timers/promises'

const INTERVAL_MS = 60_000
const REQUEST_TIMEOUT_MS = 30_000

export async function runTimerPass({ url, key, disputeMinutes, signal }) {
  const response = await fetch(new URL('/rest/v1/rpc/run_background_timers', url), {
    method: 'POST',
    headers: {
      apikey: key,
      ...(key.startsWith('sb_secret_') ? {} : { Authorization: `Bearer ${key}` }),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_dispute_minutes: disputeMinutes }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
  })
  if (!response.ok) throw new Error(`Timer RPC returned HTTP ${response.status}`)
  return response.json()
}

async function main() {
  const url = process.env.SUPABASE_URL || process.env.NUXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NUXT_SUPABASE_SERVICE_KEY
  const rawMinutes = process.env.P2P_DISPUTE_ESCALATION_MINUTES
  const disputeMinutes = rawMinutes ? Number(rawMinutes) : null
  if (!url || !key || (disputeMinutes !== null &&
    (!Number.isInteger(disputeMinutes) || disputeMinutes < 1 || disputeMinutes > 525_600))) {
    console.error('[timers] Set the Supabase URL and service role key. If set, P2P_DISPUTE_ESCALATION_MINUTES must be an integer from 1 to 525600.')
    process.exitCode = 1
    return
  }

  const stop = new AbortController()
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => stop.abort())
  }
  console.info('[timers] Started')
  while (!stop.signal.aborted) {
    try {
      const counts = await runTimerPass({ url, key, disputeMinutes, signal: stop.signal })
      if (Object.values(counts).some(count => count > 0)) console.info('[timers]', counts)
    } catch (error) {
      if (!stop.signal.aborted) console.error('[timers]', error.message)
    }
    await delay(INTERVAL_MS, undefined, { signal: stop.signal }).catch(() => {})
  }
}

if (import.meta.main) await main()
