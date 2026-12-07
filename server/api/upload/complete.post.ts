import { requireUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { trackUpload, getFileTypeCategory } from '~/server/utils/storage'

/** Records a direct-to-storage upload once the object really exists. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<{ bucket?: string, path?: string, filename?: string }>(event)
  const bucket = String(body?.bucket || '')
  const path = String(body?.path || '')

  if (!bucket || !path.startsWith(`${user.id}/`) || path.includes('..')) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid upload path' })
  }

  const slash = path.lastIndexOf('/')
  const { data } = await getServiceClient().storage
    .from(bucket)
    .list(path.slice(0, slash), { search: path.slice(slash + 1), limit: 1 })
  const object = data?.find(item => item.name === path.slice(slash + 1))
  if (!object) throw createError({ statusCode: 404, statusMessage: 'Uploaded file not found' })

  const size = Number(object.metadata?.size) || 0
  const type = String(object.metadata?.mimetype || 'application/octet-stream')
  const tracked = await trackUpload(user.id, path, size, type, bucket, {
    originalFilename: body?.filename,
    category: getFileTypeCategory(type),
    direct: true
  })

  return { id: tracked?.id, size, type, uploadedAt: tracked?.uploaded_at || new Date().toISOString() }
})
