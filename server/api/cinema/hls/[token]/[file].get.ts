import { getServiceClient } from '~/server/utils/supabase-admin'
import { CINEMA_BUCKET } from '~/server/utils/cinema'
import { readHlsToken } from '~/server/utils/cinema-hls'

const FILE = /^(master|\d{3,4}p)\.m3u8$/

/**
 * Entitlement-scoped HLS playlists. The token is minted only for viewers allowed to watch; segment
 * lines are rewritten to short-lived signed storage URLs, so the private bucket is never exposed.
 */
export default defineEventHandler(async (event) => {
  const access = readHlsToken(String(getRouterParam(event, 'token')))
  const file = String(getRouterParam(event, 'file'))
  if (!access || !FILE.test(file)) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  const db = getServiceClient()
  const { data: title } = await db.from('media_titles' as never).select('status, hls_status').eq('id', access.titleId).maybeSingle()
  const t = title as { status: string, hls_status: string } | null
  if (!t || t.hls_status !== 'ready' || t.status === 'rejected' || t.status === 'taken_down') throw createError({ statusCode: 404, statusMessage: 'Not found' })
  const prefix = `hls/${access.titleId}`
  const { data: blob, error } = await db.storage.from(CINEMA_BUCKET).download(`${prefix}/${file}`)
  if (error || !blob) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  let text = await blob.text()
  if (file !== 'master.m3u8') {
    const segments = [...new Set(text.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')))]
    const ttl = Math.max(60, access.expiresAt - Math.floor(Date.now() / 1000))
    const { data: signed } = await db.storage.from(CINEMA_BUCKET).createSignedUrls(segments.map(s => `${prefix}/${s}`), ttl)
    const urls = new Map((signed ?? []).filter(s => s.signedUrl).map(s => [String(s.path).slice(prefix.length + 1), s.signedUrl]))
    if (urls.size !== segments.length) throw createError({ statusCode: 503, statusMessage: 'Stream not ready' })
    text = text.split('\n').map(l => urls.get(l.trim()) ?? l).join('\n')
  }
  setHeader(event, 'Content-Type', 'application/vnd.apple.mpegurl')
  setHeader(event, 'Cache-Control', 'private, max-age=60')
  return text
})
