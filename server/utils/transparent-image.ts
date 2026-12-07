import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { STORAGE_CONFIG } from '~/server/utils/storage'
import { mediaCdnBase } from '~/server/utils/media-cdn'

const PUBLIC_PATH = /\/storage\/v1\/object\/public\/([^/]+)\/(.+)$/

/**
 * Paper photo (opaque JPG/PNG) → PNG with the paper made transparent. Adapts to the paper's
 * own brightness, so grey phone photos clear as well as white scans: clears a dark surround
 * touching the edges, takes the dominant light level as paper, fades pixels near it to
 * transparent and, on grey paper, stretches the ink so it stays dark on a white page.
 */
export const removePaperBackground = async (input: Buffer): Promise<Buffer> => {
  const { data, info } = await sharp(input).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width: w, height: h } = info
  const n = w * h
  const lum = new Uint8Array(n)
  for (let i = 0, j = 0; j < n; i += 4, j++) lum[j] = Math.round(0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!)
  // Dark scanner/photo surround touching the edges (e.g. black corners around a stamp card).
  const surround = new Uint8Array(n)
  const isDark = (j: number) => { const i = j * 4; return lum[j]! < 60 && Math.max(data[i]!, data[i + 1]!, data[i + 2]!) - Math.min(data[i]!, data[i + 1]!, data[i + 2]!) < 30 }
  const edge: number[] = []
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x)
  for (let y = 0; y < h; y++) edge.push(y * w, y * w + w - 1)
  // Only a real surround covers much of the border; ink of a tightly cropped signature touches it in a few spots.
  const stack = edge.filter(isDark).length >= edge.length * 0.2 ? edge : []
  while (stack.length) {
    const j = stack.pop()!
    if (surround[j] || !isDark(j)) continue
    surround[j] = 1
    const x = j % w
    if (x > 0) stack.push(j - 1)
    if (x < w - 1) stack.push(j + 1)
    if (j >= w) stack.push(j - w)
    if (j < n - w) stack.push(j + w)
  }
  const sorted = Uint8Array.from(lum.filter((_, j) => !surround[j])).sort()
  if (!sorted.length) return sharp(input).png().toBuffer()
  const paper = sorted[Math.floor(sorted.length * 0.85)]!
  const ink = sorted[Math.floor(sorted.length * 0.02)]!
  const range = Math.max(paper - ink, 1)
  const margin = Math.max(8, range * 0.12)
  const ramp = Math.max(20, range * 0.35)
  const stretch = paper < 230
  for (let i = 0, j = 0; j < n; i += 4, j++) {
    data[i + 3] = surround[j] ? 0 : Math.round(255 * Math.min(1, Math.max(0, (paper - margin - lum[j]!) / ramp)))
    if (stretch) for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, Math.max(0, Math.round((data[i + c]! - ink) * 255 / range)))
  }
  const png = await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer()
  return sharp(png).trim().png().toBuffer().catch(() => png)
}

type OwnUpload = { bucket: string, path: string, supabaseOrigin: string }

/** Only our own Supabase Storage uploads bucket (direct or via the media CDN): no arbitrary server-side fetches or writes. */
const ownUpload = (url: string): OwnUpload | null => {
  const supabaseUrl = String(useRuntimeConfig().public.supabase?.url || process.env.NUXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '')
  let parsed: URL
  try { parsed = new URL(url) } catch { return null }
  if (!supabaseUrl) return null
  const supabaseOrigin = new URL(supabaseUrl).origin
  // Uploads come back as media CDN URLs (`${MEDIA_CDN_BASE}/<bucket>/<path>`) or direct Storage URLs.
  const cdn = mediaCdnBase()
  const cdnPath = cdn && url.startsWith(cdn) ? /^([^/]+)\/([^?#]+)/.exec(url.slice(cdn.length)) : null
  const match = cdnPath ?? (parsed.origin === supabaseOrigin ? PUBLIC_PATH.exec(parsed.pathname) : null)
  if (!match || match[1] !== STORAGE_CONFIG.buckets.uploads.name || match[2]!.split('/').some(seg => seg === '..' || seg === '.' || !seg)) return null
  return { bucket: match[1], path: match[2]!, supabaseOrigin }
}

const fetchUpload = async (u: OwnUpload): Promise<Buffer | null> => {
  const res = await fetch(new URL(`/storage/v1/object/public/${u.bucket}/${u.path}`, u.supabaseOrigin), { redirect: 'error', signal: AbortSignal.timeout(15_000) })
  return res.ok ? Buffer.from(await res.arrayBuffer()) : null
}

/** Content-addressed under a dedicated prefix, so it can never overwrite another object. */
const storeBranding = async (png: Buffer): Promise<string | null> => {
  const target = `statement-branding/${createHash('sha256').update(png).digest('hex')}.png`
  const storage = getServiceClient().storage.from(STORAGE_CONFIG.buckets.uploads.name)
  const { error } = await storage.upload(target, png, { upsert: true, contentType: 'image/png', cacheControl: '31536000' })
  return error ? null : storage.getPublicUrl(target).data.publicUrl
}

/**
 * Signatures and stamps are often photographed on paper (JPG), so the page shows as a box on
 * the statement. Re-encode them with `removePaperBackground` and store the copy next to the original.
 * Returns the original URL when the image already has transparency or cannot be processed.
 */
export const toTransparentPng = async (url: string): Promise<string> => {
  const own = ownUpload(url)
  if (!own) return url
  try {
    const input = await fetchUpload(own)
    if (!input || !(await sharp(input).stats()).isOpaque) return url
    return (await storeBranding(await removePaperBackground(input))) ?? url
  } catch (err) {
    console.warn('[statement] could not make image transparent', (err as Error).message)
    return url
  }
}

/** Repaint a signature's strokes in one pen colour (e.g. blue ink), keeping their shape and soft edges. */
export const inkSignature = async (url: string, hex: string): Promise<string> => {
  const own = ownUpload(url)
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  if (!own || !m) return url
  try {
    let input = await fetchUpload(own)
    if (!input) return url
    if ((await sharp(input).stats()).isOpaque) input = await removePaperBackground(input)
    const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const [r, g, b] = [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)]
    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!
      // Dark ink keeps its opacity; light leftovers (paper haze) fade out.
      data[i + 3] = Math.round(data[i + 3]! * Math.min(1, (255 - lum) / 128))
      data[i] = r; data[i + 1] = g; data[i + 2] = b
    }
    const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer()
    return (await storeBranding(png)) ?? url
  } catch (err) {
    console.warn('[statement] could not recolour signature', (err as Error).message)
    return url
  }
}
