import { Agent, setGlobalDispatcher } from 'undici'

/**
 * Every Supabase/Cloudflare/FCM call goes through fetch. One shared keep-alive pool with a
 * per-origin cap and hard timeouts stops a slow upstream from piling up sockets and stalled requests.
 */
export default defineNitroPlugin(() => {
  if (import.meta.prerender) return
  setGlobalDispatcher(new Agent({
    connections: Number(process.env.HTTP_POOL_CONNECTIONS || 64),
    keepAliveTimeout: 30_000,
    keepAliveMaxTimeout: 120_000,
    connectTimeout: 10_000,
    headersTimeout: 30_000,
    // Idle time between body chunks, not total: long media streams keep flowing.
    bodyTimeout: 120_000
  }))
})
