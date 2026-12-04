import { WORKER_JOBS } from '~/server/workers/jobs'

/**
 * Background timers (status expiry, P2P escrow/dispute timers, scheduled publishing).
 * VIORP_JOBS controls where they run:
 *   worker  - this process is the dedicated worker service (Northflank "viorp-worker")
 *   off     - web instances when a worker service exists
 *   inline  - default; the web process runs them itself (single-instance hosting)
 */
export default defineNitroPlugin(() => {
  if (import.meta.prerender) return
  const mode = (process.env.VIORP_JOBS || 'inline').toLowerCase()
  if (mode === 'off') return
  if (!(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY)) return

  const running = new Set<string>()
  const timers: ReturnType<typeof setInterval>[] = []
  for (const job of WORKER_JOBS) {
    const tick = async () => {
      if (running.has(job.name)) return
      running.add(job.name)
      try {
        const n = await job.run()
        if (n > 0) console.info(`[worker] ${job.name}: ${n}`)
      } catch (e) {
        console.warn(`[worker] ${job.name} failed:`, e instanceof Error ? e.message : e)
      } finally {
        running.delete(job.name)
      }
    }
    // Stagger first runs so a cold start does not fire every job at once.
    setTimeout(tick, 5_000 + Math.floor(Math.random() * 10_000))
    const t = setInterval(tick, job.everyMs)
    t.unref?.()
    timers.push(t)
  }
  console.info(`[worker] ${WORKER_JOBS.length} jobs scheduled (mode=${mode})`)
})
