import { createError } from 'h3'

/** Same rules as Facebook's scheduler: at least 10 minutes ahead, at most 1 year (our limit). */
export const SCHEDULE_MIN_LEAD_MS = 10 * 60_000
export const SCHEDULE_MAX_AHEAD_MS = 365 * 86_400_000

export function validateScheduleTime(value: unknown): string {
  const at = new Date(String(value))
  if (Number.isNaN(at.getTime())) throw createError({ statusCode: 400, statusMessage: 'Invalid scheduled time' })
  // 1 minute of grace for the time spent filling in the form / network latency.
  if (at.getTime() < Date.now() + SCHEDULE_MIN_LEAD_MS - 60_000) {
    throw createError({ statusCode: 400, statusMessage: 'Schedule at least 10 minutes from now' })
  }
  if (at.getTime() > Date.now() + SCHEDULE_MAX_AHEAD_MS) throw createError({ statusCode: 400, statusMessage: 'Posts can be scheduled up to 1 year ahead' })
  return at.toISOString()
}
