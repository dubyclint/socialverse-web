import { getServiceClient } from '~/server/utils/supabase-admin'
import { sweepViewOnce } from '~/server/utils/view-once'

/** Burns opened/expired View Once media every 5 minutes (idempotent, so several instances are safe). */
export default defineNitroPlugin(() => {
  if (import.meta.prerender || process.env.NITRO_PRERENDER === 'true') return
  const run = () => { void sweepViewOnce(getServiceClient()).catch(() => undefined) }
  setTimeout(run, 60_000)
  setInterval(run, 5 * 60_000).unref?.()
})
