import { randomUUID } from 'node:crypto'
import { requireUser } from '~/server/utils/auth'
import { enforceRateLimit } from '~/server/utils/rate-limit'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { CINEMA_BUCKET, requireCinemaCreator } from '~/server/utils/cinema'

const TYPES: Record<string, string> = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'video/x-m4v': 'm4v', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/wav': 'wav', 'audio/x-wav': 'wav' }

/** Signed upload slot in the private cinema bucket; playback only through entitlement-checked signed URLs. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  await enforceRateLimit(event, 'cinema:upload', { limit: 10, windowMs: 60 * 60_000 }, user.id)
  await requireCinemaCreator(user.id)
  const body = await readBody<{ mimeType?: string, size?: number }>(event)
  const ext = TYPES[String(body?.mimeType)]
  if (!ext) throw createError({ statusCode: 415, statusMessage: 'Upload an MP4, WebM, MOV, M4V, MP3, M4A, AAC or WAV file' })
  const path = `${user.id}/${randomUUID()}.${ext}`
  const { data, error } = await getServiceClient().storage.from(CINEMA_BUCKET).createSignedUploadUrl(path)
  if (error || !data) throw createError({ statusCode: 503, statusMessage: error?.message || 'Upload unavailable' })
  return { path, signedUrl: data.signedUrl }
})
