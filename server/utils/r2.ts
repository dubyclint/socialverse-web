import { AwsClient } from 'aws4fetch'

/**
 * Cloudflare R2 as a second media store (S3 API, no egress fees). Configure:
 * R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_BASE_URL.
 * MEDIA_STORAGE=r2 sends every new public upload there; otherwise R2 is only the fallback
 * when Supabase Storage refuses an upload (quota, size cap, outage).
 * Object keys are `<supabase bucket>/<path>`, so URLs and `<video>.poster.jpg` keep the same shape.
 */
let client: AwsClient | null = null

const env = () => ({
  account: process.env.R2_ACCOUNT_ID?.trim(),
  key: process.env.R2_ACCESS_KEY_ID?.trim(),
  secret: process.env.R2_SECRET_ACCESS_KEY?.trim(),
  bucket: process.env.R2_BUCKET?.trim(),
  publicBase: process.env.R2_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '')
})

export const r2Enabled = () => {
  const e = env()
  return Boolean(e.account && e.key && e.secret && e.bucket && e.publicBase)
}

export const r2Primary = () => r2Enabled() && (process.env.MEDIA_STORAGE || '').toLowerCase() === 'r2'

const r2 = () => {
  const e = env()
  client ??= new AwsClient({ accessKeyId: e.key!, secretAccessKey: e.secret!, service: 's3', region: 'auto' })
  return client
}

const objectUrl = (bucket: string, path: string) => {
  const e = env()
  return `https://${e.account}.r2.cloudflarestorage.com/${e.bucket}/${[bucket, ...path.split('/')].map(encodeURIComponent).join('/')}`
}

export const r2PublicUrl = (bucket: string, path: string) => `${env().publicBase}/${bucket}/${path}`

export const r2SignedPut = async (bucket: string, path: string, seconds = 3600) => {
  const url = new URL(objectUrl(bucket, path))
  url.searchParams.set('X-Amz-Expires', String(seconds))
  const signed = await r2().sign(new Request(url, { method: 'PUT' }), { aws: { signQuery: true } })
  return signed.url
}

export const r2Head = async (bucket: string, path: string) => {
  const res = await r2().fetch(objectUrl(bucket, path), { method: 'HEAD' })
  if (!res.ok) return null
  return { size: Number(res.headers.get('content-length') || 0), type: res.headers.get('content-type') || 'application/octet-stream' }
}

export const r2FirstBytes = async (bucket: string, path: string, n = 64) => {
  const res = await r2().fetch(objectUrl(bucket, path), { headers: { Range: `bytes=0-${n - 1}` } })
  return res.ok ? new Uint8Array(await res.arrayBuffer()) : null
}

export const r2Delete = async (bucket: string, path: string) => {
  const res = await r2().fetch(objectUrl(bucket, path), { method: 'DELETE' })
  return res.ok || res.status === 404
}
