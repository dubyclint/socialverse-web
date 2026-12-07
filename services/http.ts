// ============================================================================
// FILE: /services/http.ts - CENTRALIZED NETWORK ORCHESTRATOR
// ============================================================================
// Delegates to the app-wide $fetch so every service call gets the same auth
// handling: cookie on web, Bearer on native, refresh-and-retry on 401, retries on
// transient 5xx/timeouts, and the acting-as identity header.
// ============================================================================
import { applyActingAs } from '~/utils/acting-as'

type ApiOptions = NonNullable<Parameters<typeof $fetch>[1]>

export const api = <T = any>(path: string, options: ApiOptions = {}): Promise<T> => {
  const opts = { timeout: 20_000, ...options } as ApiOptions
  applyActingAs(opts as { headers?: HeadersInit })
  return (globalThis.$fetch as typeof $fetch)(`/api${path.startsWith('/') ? path : `/${path}`}`, opts) as Promise<T>
}

/** Unwraps `{ data: T }` envelopes returned by the backend, passing through bare `T`. */
export const unwrap = <T>(res: unknown): T => {
  if (res && typeof res === 'object' && 'data' in res) {
    return (res as { data: T }).data
  }
  return res as T
}
