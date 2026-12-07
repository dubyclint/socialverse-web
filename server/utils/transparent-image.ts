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

/**
 * Signatures and stamps are often photographed on paper (JPG), so the page shows as a box on
 * the statement. Re-encode them with `removePaperBackground` and store the copy next to the original.
 * Returns the original URL when the image already has transparency or cannot be processed.
 */
export const toTransparentPng = async (url: string): Promise<string> => {
  const supabaseUrl = String(useRuntimeConfig().public.supabase?.url || process.env.NUXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '')
  let parsed: URL
  try { parsed = new URL(url) } catch { return url }
  if (!supabaseUrl) return url
  const supabaseOrigin = new URL(supabaseUrl).origin
  // Uploads come back as media CDN URLs (`${MEDIA_CDN_BASE}/<bucket>/<path>`) or direct Storage URLs.
  const cdn = mediaCdnBase()
  const cdnPath = cdn && url.startsWith(cdn) ? /^([^/]+)\/([^?#]+)/.exec(url.slice(cdn.length)) : null
  const match = cdnPath ?? (parsed.origin === supabaseOrigin ? PUBLIC_PATH.exec(parsed.pathname) : null)
  // Only our own Supabase Storage uploads bucket: no arbitrary server-side fetches or writes.
  if (!match || match[1] !== STORAGE_CONFIG.buckets.uploads.name || match[2]!.split('/').some(seg => seg === '..' || seg === '.' || !seg)) return url
  try {
    const source = new URL(`/storage/v1/object/public/${match[1]}/${match[2]}`, supabaseOrigin)
    const res = await fetch(source, { redirect: 'error', signal: AbortSignal.timeout(15_000) })
    if (!res.ok) return url
    const input = Buffer.from(await res.arrayBuffer())
    if (!(await sharp(input).stats()).isOpaque) return url
    const png = await removePaperBackground(input)
    // Content-addressed under a dedicated prefix, so it can never overwrite another object.
    const target = `statement-branding/${createHash('sha256').update(png).digest('hex')}.png`
    const storage = getServiceClient().storage.from(STORAGE_CONFIG.buckets.uploads.name)
    const { error } = await storage.upload(target, png, { upsert: true, contentType: 'image/png', cacheControl: '31536000' })
    if (error) return url
    return storage.getPublicUrl(target).data.publicUrl
  } catch (err) {
    console.warn('[statement] could not make image transparent', (err as Error).message)
    return url
  }
}
