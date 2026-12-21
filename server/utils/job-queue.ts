import { getServiceClient } from '~/server/utils/supabase-admin'
import { sendPushAlert } from '~/server/utils/send-push-alert'

type Handler = (payload: Record<string, any>) => Promise<unknown>

/** Durable work that must not slow a request down or be lost on a restart. Add a kind here to queue it. */
const HANDLERS: Record<string, Handler> = {
  push: p => sendPushAlert(p.userId, p.title, p.body, p.options ?? {})
}

interface JobRow { id: number, kind: string, payload: Record<string, any>, attempts: number, max_attempts: number }

/** Queues a job; returns false (so the caller can run it inline) when the queue is unavailable. */
export const enqueueJob = async (kind: keyof typeof HANDLERS, payload: Record<string, unknown>, delayMs = 0): Promise<boolean> => {
  const { error } = await getServiceClient().from('job_queue' as never)
    .insert({ kind, payload, run_at: new Date(Date.now() + delayMs).toISOString() } as never)
  if (error) console.warn('[jobs] enqueue failed:', error.message)
  return !error
}

/** Push that doesn't hold up the request; falls back to sending inline if the queue table is missing. */
export const queuePushAlert = async (userId: string, title: string, body: string, options: Record<string, unknown> = {}) => {
  if (await enqueueJob('push', { userId, title, body, options })) return true
  return sendPushAlert(userId, title, body, options)
}

/** Claims a batch (FOR UPDATE SKIP LOCKED, so several workers never take the same job) and runs it with retry + backoff. */
export const processJobQueue = async (batch = 20): Promise<number> => {
  const db = getServiceClient()
  const { data, error } = await db.rpc('claim_jobs' as never, { p_limit: batch, p_lease_seconds: 120 } as never)
  if (error) throw new Error(`claim_jobs: ${error.message}`)
  const jobs = (data ?? []) as JobRow[]
  for (const job of jobs) {
    const handler = HANDLERS[job.kind]
    try {
      if (!handler) throw new Error(`no handler for ${job.kind}`)
      await handler(job.payload)
      await db.from('job_queue' as never).update({ done_at: new Date().toISOString(), locked_until: null, last_error: null } as never).eq('id', job.id)
    } catch (e) {
      const retryIn = Math.min(3600, 15 * 2 ** job.attempts) * 1000
      await db.from('job_queue' as never).update({
        locked_until: null,
        run_at: new Date(Date.now() + retryIn).toISOString(),
        last_error: (e instanceof Error ? e.message : String(e)).slice(0, 500)
      } as never).eq('id', job.id)
    }
  }
  return jobs.length
}
