import { createError, getRequestHeader, setResponseHeader, setResponseStatus } from 'h3'
import { PUBLIC_MEDIA_BUCKETS, supabaseStorageBase } from '~/server/utils/media-cdn'

const PASS = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified']

/** Edge-cacheable proxy for public Supabase Storage objects (paths are unique per upload, so immutable). */
export default defineEventHandler(async (event) => {
  const path = String(event.context.params?.path || '')
  const [bucket, ...rest] = path.split('/')
  if (!bucket || !PUBLIC_MEDIA_BUCKETS.has(bucket) || !rest.length || rest.some(s => !s || s === '..' || s === '.')) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }
  const base = supabaseStorageBase()
  if (!base) throw createError({ statusCode: 503, statusMessage: 'Storage not configured' })

  const range = getRequestHeader(event, 'range')
  const upstream = await fetch(base + [bucket, ...rest].map(s => encodeURIComponent(decodeURIComponent(s))).join('/'), {
    headers: range ? { range } : {}
  })
  if (!upstream.ok && upstream.status !== 206) {
    throw createError({ statusCode: upstream.status === 400 ? 404 : upstream.status, statusMessage: 'Not found' })
  }
  setResponseStatus(event, upstream.status)
  for (const h of PASS) {
    const v = upstream.headers.get(h)
    if (v) setResponseHeader(event, h, v)
  }
  setResponseHeader(event, 'cache-control', 'public, max-age=31536000, immutable')
  setResponseHeader(event, 'access-control-allow-origin', '*')
  return upstream.body
})
