import { readBody } from 'h3'
import { requireUser } from '~/server/utils/auth'
import { requireUuid } from '~/server/utils/input'
import { enforceRateLimit } from '~/server/utils/rate-limit'
import { getServiceClient } from '~/server/utils/supabase-admin'

const MAX_MINUTES = 365 * 24 * 60

/** Stop one person messaging and/or calling me for a set time; `minutes: 0` lifts it. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  await enforceRateLimit(event, 'chat:restrict', { limit: 30, windowMs: 60_000 }, user.id)
  const body = await readBody<{ userId?: string, minutes?: number, messages?: boolean, voice?: boolean, video?: boolean }>(event)
  const targetId = requireUuid(body?.userId, 'userId')
  if (targetId === user.id) throw createError({ statusCode: 400, statusMessage: 'You can’t restrict yourself' })
  const db = getServiceClient()
  const minutes = Math.floor(Number(body?.minutes) || 0)
  if (minutes <= 0) {
    await db.from('chat_contact_restrictions' as never).delete().eq('owner_id' as never, user.id as never).eq('target_id' as never, targetId as never)
    return { restriction: null }
  }
  const row = {
    owner_id: user.id,
    target_id: targetId,
    block_messages: body?.messages !== false,
    block_voice: body?.voice !== false,
    block_video: body?.video !== false,
    until: new Date(Date.now() + Math.min(minutes, MAX_MINUTES) * 60_000).toISOString()
  }
  if (!row.block_messages && !row.block_voice && !row.block_video) throw createError({ statusCode: 400, statusMessage: 'Choose messages, voice or video calls' })
  const { error } = await db.from('chat_contact_restrictions' as never).upsert(row as never, { onConflict: 'owner_id,target_id' })
  if (error) throw createError({ statusCode: 500, statusMessage: 'Could not save the restriction' })
  return { restriction: row }
})
