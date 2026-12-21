const statusOf = (err: unknown): number | undefined => {
  const value = err as { statusCode?: number | string, status?: number | string, response?: { status?: number } } | null
  const raw = value?.statusCode ?? value?.status ?? value?.response?.status
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? n : undefined
}

/** Network drops, timeouts, rate limits and 5xx (e.g. a server restarting during a deploy) are transient; other 4xx are not. */
export const isTransientError = (err: unknown) => {
  const status = statusOf(err)
  return !status || status >= 500 || status === 408 || status === 425 || status === 429
}

/** Runs `fn`, retrying transient failures `retries` times with `delayMs` between attempts. */
export const withRetry = async <T>(fn: (attempt: number) => Promise<T>, { retries = 2, delayMs = 3000 } = {}): Promise<T> => {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn(attempt)
    } catch (err) {
      if (attempt >= retries || !isTransientError(err)) throw err
      await new Promise(resolve => setTimeout(resolve, delayMs))
    }
  }
}
