import { randomUUID } from 'node:crypto'
import { requireAuth } from '~/server/gateway/auth/auth-bouncer'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { requireUuid } from '~/server/utils/input'
import { enforceRateLimit } from '~/server/utils/rate-limit'
import { VIEW_ONCE_BUCKET } from '~/server/utils/view-once'

const TYPES: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/heic': 'heic', 'image/heif': 'heif',
  'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/3gpp': '3gp'
}
const MAX_BYTES = 50 * 1024 * 1024

/** One-time signed upload into the private View Once bucket, under a random name in the chat's folder. */
export default defineEventHandler(async (event) => {
  const user = await requireAuth(event)
  const body = await readBody<{ chatId?: string, mime?: string, size?: number }>(event)
  const chatId = requireUuid(body?.chatId, 'chat id')
  const mime = String(body?.mime || '').toLowerCase()
  const ext = TYPES[mime]
  if (!ext) throw createError({ statusCode: 415, statusMessage: 'View once supports photos and videos only' })
  if (!(Number(body?.size) > 0) || Number(body.size) > MAX_BYTES) throw createError({ statusCode: 413, statusMessage: 'View once media must be under 50 MB' })
  await enforceRateLimit(event, 'chat:view-once-upload', { limit: 20, windowMs: 60_000 }, user.id)

  const db = getServiceClient()
  const { data: member } = await db.from('chat_room_members').select('room_id').eq('room_id', chatId).eq('user_id', user.id).maybeSingle()
  if (!member) throw createError({ statusCode: 403, statusMessage: 'Not a member of this chat' })

  const path = `${chatId}/${user.id}/${randomUUID()}.${ext}`
  const { data, error } = await db.storage.from(VIEW_ONCE_BUCKET).createSignedUploadUrl(path)
  if (error || !data) throw createError({ statusCode: 500, statusMessage: error?.message || 'Could not prepare upload' })
  return { path, token: data.token, bucket: VIEW_ONCE_BUCKET, kind: mime.startsWith('video/') ? 'video' : 'image' }
})
