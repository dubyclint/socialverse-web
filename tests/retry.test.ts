import { describe, expect, it, vi } from 'vitest'
import { isTransientError, withRetry } from '~/utils/retry'

describe('withRetry', () => {
  it('retries transient failures then succeeds', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce({ statusCode: 503 })
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValue('ok')
    await expect(withRetry(fn, { delayMs: 0 })).resolves.toBe('ok')
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('gives up after the retry budget', async () => {
    const fn = vi.fn().mockRejectedValue({ statusCode: 503 })
    await expect(withRetry(fn, { delayMs: 0 })).rejects.toEqual({ statusCode: 503 })
    expect(fn).toHaveBeenCalledTimes(3)
  })

  it('does not retry client errors', async () => {
    const fn = vi.fn().mockRejectedValue({ statusCode: 413 })
    await expect(withRetry(fn, { delayMs: 0 })).rejects.toEqual({ statusCode: 413 })
    expect(fn).toHaveBeenCalledTimes(1)
  })

  it('classifies statuses', () => {
    expect(isTransientError({ status: '502' })).toBe(true)
    expect(isTransientError({ status: 429 })).toBe(true)
    expect(isTransientError({ statusCode: '409' })).toBe(false)
    expect(isTransientError({ statusCode: 403 })).toBe(false)
  })
})
