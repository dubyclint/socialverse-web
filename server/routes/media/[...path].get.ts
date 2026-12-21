import { createError, getQuery, getRequestHeader, setResponseHeader, setResponseStatus } from 'h3'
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
  const objectPath = [bucket, ...rest].map(s => encodeURIComponent(decodeURIComponent(s))).join('/')
  // ?w=<px> on a photo: resized by Supabase Image Transformations (Pro) when SUPABASE_IMAGE_TRANSFORMS=on, else the original.
  const width = Number(getQuery(event).w)
  const resize = process.env.SUPABASE_IMAGE_TRANSFORMS === 'on' && !range && Number.isInteger(width) && width >= 32 && width <= 2560 && /\.(jpe?g|png|webp)$/i.test(rest.at(-1) || '')
  const upstreamUrl = resize
    ? `${base.replace('/storage/v1/object/public/', '/storage/v1/render/image/public/')}${objectPath}?width=${width}&quality=75&resize=contain`
    : base + objectPath
  // Stop the upstream download when the viewer leaves (e.g. scrolls past a video), so storage sockets are freed.
  const ac = new AbortController()
  event.node.res.once('close', () => { if (!event.node.res.writableFinished) ac.abort() })
  const upstream = await fetch(upstreamUrl, { headers: range ? { range } : {}, signal: ac.signal })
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
