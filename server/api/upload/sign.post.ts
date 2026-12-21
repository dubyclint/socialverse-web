import { serverSupabaseClient } from '#supabase/server'
import { requireUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { validateFile, generateUniqueFilename, getUserStorageUsage } from '~/server/utils/storage'
import { PUBLIC_MEDIA_BUCKETS } from '~/server/utils/media-cdn'
import { r2Enabled, r2Primary, r2PublicUrl, r2SignedPut } from '~/server/utils/r2'

/**
 * Issues a one-time signed URL so the browser uploads straight to storage.
 * Large files never pass through Cloudflare (100 MB body cap) or the web
 * instances (which buffered whole files in memory and reset on big videos).
 */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<{ bucket?: string, filename?: string, mimeType?: string, size?: number, posterFor?: string, storage?: string }>(event)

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
  // R2 when it is the primary store, when the client asks after Supabase refused the file, or when Supabase can't sign.
  const r2Ok = r2Enabled() && PUBLIC_MEDIA_BUCKETS.has(bucket)
  const toR2 = async () => ({ bucket, path, storage: 'r2' as const, signedUrl: await r2SignedPut(bucket, path), publicUrl: r2PublicUrl(bucket, path), fallback: null })
  if (r2Ok && (r2Primary() || body?.storage === 'r2')) return toR2()

  const { data, error } = await getServiceClient().storage.from(bucket).createSignedUploadUrl(path)
  if (error || !data) {
    if (r2Ok) return toR2()
    throw createError({ statusCode: 500, statusMessage: 'Could not prepare upload: ' + (error?.message || 'unknown error') })
  }

  const supabase = await serverSupabaseClient(event)
  const { data: { publicUrl } } = supabase.storage.from(bucket).getPublicUrl(path)

  return { bucket, path, storage: 'supabase' as const, signedUrl: data.signedUrl, publicUrl, fallback: r2Ok ? 'r2' as const : null }
})
