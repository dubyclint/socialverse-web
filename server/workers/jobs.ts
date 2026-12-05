import { getServiceClient } from '~/server/utils/supabase-admin'

export interface WorkerJob {
  name: string
  everyMs: number
  run: () => Promise<number>
}

const rpcCount = async (fn: string, args: Record<string, unknown> = {}): Promise<number> => {
  const { data, error } = await getServiceClient().rpc(fn as never, args as never)
  if (error) throw new Error(`${fn}: ${error.message}`)
  return Number(data ?? 0)
}

/**
 * Jobs run by the background worker (server/plugins/background-worker.ts). Every job
 * is a single idempotent SQL function so the database does the work in one round trip.
 */
export const WORKER_JOBS: WorkerJob[] = [
  { name: 'p2p-escrow-expiry', everyMs: 60_000, run: () => rpcCount('expire_p2p_trades') },
  { name: 'p2p-dispute-escalation', everyMs: 15 * 60_000, run: () => rpcCount('escalate_stale_p2p_disputes', { p_hours: Number(process.env.P2P_DISPUTE_ESCALATE_HOURS || 24) }) },
  { name: 'status-expiry', everyMs: 10 * 60_000, run: () => rpcCount('expire_user_statuses') },
  { name: 'post-momentum', everyMs: 60_000, run: () => rpcCount('refresh_post_momentum') },
  { name: 'scheduled-publishing', everyMs: 60_000, run: () => rpcCount('publish_scheduled_posts') },
  { name: 'statement-retention', everyMs: 6 * 3600_000, run: () => rpcCount('purge_statement_retention') }
]
