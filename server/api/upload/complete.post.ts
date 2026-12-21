import { requireUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { trackUpload, getFileTypeCategory } from '~/server/utils/storage'
import { signatureMatches } from '~/server/utils/file-signature'
import { r2Delete, r2Enabled, r2FirstBytes, r2Head } from '~/server/utils/r2'

/** Records a direct-to-storage upload once the object really exists. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<{ bucket?: string, path?: string, filename?: string, storage?: string }>(event)
  const bucket = String(body?.bucket || '')
  const path = String(body?.path || '')

  if (!bucket || !path.startsWith(`${user.id}/`) || path.includes('..')) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid upload path' })
  }

  if (body?.storage === 'r2') {
    if (!r2Enabled()) throw createError({ statusCode: 400, statusMessage: 'R2 storage is not configured' })
    const meta = await r2Head(bucket, path)
    if (!meta) throw createError({ statusCode: 404, statusMessage: 'Uploaded file not found' })
    const head = await r2FirstBytes(bucket, path).catch(() => null)
    if (!head || !signatureMatches(head, meta.type)) {
      await r2Delete(bucket, path)
      throw createError({ statusCode: 415, statusMessage: 'This file is not a valid ' + (meta.type.split('/')[0] || 'file') })
    }
    const tracked = await trackUpload(user.id, path, meta.size, meta.type, `r2:${bucket}`, {
      originalFilename: body?.filename,
      category: getFileTypeCategory(meta.type),
      direct: true
    })
    return { id: tracked?.id, size: meta.size, type: meta.type, uploadedAt: tracked?.uploaded_at || new Date().toISOString() }
  }

  const slash = path.lastIndexOf('/')
  const { data } = await getServiceClient().storage
    .from(bucket)
    .list(path.slice(0, slash), { search: path.slice(slash + 1), limit: 1 })
  const object = data?.find(item => item.name === path.slice(slash + 1))
  if (!object) throw createError({ statusCode: 404, statusMessage: 'Uploaded file not found' })

  const size = Number(object.metadata?.size) || 0
  const type = String(object.metadata?.mimetype || 'application/octet-stream')

  // The browser only declared a type; read the first bytes and drop anything that isn't what it claims.
  const storage = getServiceClient().storage.from(bucket)
  const { data: signed } = await storage.createSignedUrl(path, 60)
  const head = signed?.signedUrl
    ? await fetch(signed.signedUrl, { headers: { Range: 'bytes=0-63' } }).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null)
    : null
  // Fail closed: a file whose first bytes can't be read is never accepted unverified.
  if (!head) {
    await storage.remove([path])
    throw createError({ statusCode: 503, statusMessage: 'Could not verify the upload. Please try again.' })
  }
  if (!signatureMatches(new Uint8Array(head), type)) {
    await storage.remove([path])
    throw createError({ statusCode: 415, statusMessage: 'This file is not a valid ' + (type.split('/')[0] || 'file') })
  }
  const tracked = await trackUpload(user.id, path, size, type, bucket, {
    originalFilename: body?.filename,
    category: getFileTypeCategory(type),
    direct: true
  })

  return { id: tracked?.id, size, type, uploadedAt: tracked?.uploaded_at || new Date().toISOString() }
})
