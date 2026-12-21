import { serverSupabaseClient } from '#supabase/server'
import { requireUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { validateFile, generateUniqueFilename, getUserStorageUsage } from '~/server/utils/storage'

/**
 * Issues a one-time signed URL so the browser uploads straight to storage.
 * Large files never pass through Cloudflare (100 MB body cap) or the web
 * instances (which buffered whole files in memory and reset on big videos).
 */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<{ bucket?: string, filename?: string, mimeType?: string, size?: number, posterFor?: string }>(event)

  const bucket = String(body?.bucket || 'posts')
  const filename = String(body?.filename || 'file')
  const mimeType = String(body?.mimeType || '').split(';')[0]!.trim().toLowerCase()
  const size = Number(body?.size)
  if (!Number.isFinite(size) || size <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'File size is required' })
  }

  const validation = validateFile({ length: size } as Buffer, filename, bucket, mimeType)
  if (!validation.valid) {
    throw createError({ statusCode: 400, statusMessage: validation.error || 'File validation failed' })
  }

  const usage = await getUserStorageUsage(user.id)
  if (usage.isAtLimit || usage.remaining < size) {
    throw createError({ statusCode: 413, statusMessage: 'Storage quota exceeded' })
  }

  // A video's still frame lives next to it (`<video>.poster.jpg`) so any viewer can derive its URL.
  const posterFor = typeof body?.posterFor === 'string' ? body.posterFor : ''
  if (posterFor && (!posterFor.startsWith(`${user.id}/`) || posterFor.includes('..') || mimeType !== 'image/jpeg' || size > 2 * 1024 * 1024)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid poster upload' })
  }
  const path = posterFor ? `${posterFor}.poster.jpg` : generateUniqueFilename(user.id, filename)
  const { data, error } = await getServiceClient().storage.from(bucket).createSignedUploadUrl(path)
  if (error || !data) {
    throw createError({ statusCode: 500, statusMessage: 'Could not prepare upload: ' + (error?.message || 'unknown error') })
  }

  const supabase = await serverSupabaseClient(event)
  const { data: { publicUrl } } = supabase.storage.from(bucket).getPublicUrl(path)

  return { bucket, path, signedUrl: data.signedUrl, publicUrl }
})
