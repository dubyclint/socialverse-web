import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { STORAGE_CONFIG } from '~/server/utils/storage'

const PUBLIC_PATH = /\/storage\/v1\/object\/public\/([^/]+)\/(.+)$/

/**
 * Signatures and stamps are often photographed on paper (JPG), so the white page shows
 * as a box on the statement. Re-encode them as PNG with near-white pixels made transparent
 * (soft edge between 205 and 240 brightness) and store the copy next to the original.
 * Returns the original URL when the image already has transparency or cannot be processed.
 */
export const toTransparentPng = async (url: string): Promise<string> => {
  const supabaseUrl = String(useRuntimeConfig().public.supabase?.url || process.env.NUXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '')
  let parsed: URL
  try { parsed = new URL(url) } catch { return url }
  const match = PUBLIC_PATH.exec(parsed.pathname)
  // Only our own Supabase Storage uploads bucket: no arbitrary server-side fetches or writes.
  if (!match || !supabaseUrl || parsed.origin !== new URL(supabaseUrl).origin || match[1] !== STORAGE_CONFIG.buckets.uploads.name) return url
  try {
    const res = await fetch(parsed, { redirect: 'error', signal: AbortSignal.timeout(15_000) })
    if (!res.ok) return url
    const input = Buffer.from(await res.arrayBuffer())
    if (!(await sharp(input).stats()).isOpaque) return url
    const { data, info } = await sharp(input).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    for (let i = 0; i < data.length; i += 4) {
      const light = Math.min(data[i]!, data[i + 1]!, data[i + 2]!)
      if (light >= 240) data[i + 3] = 0
      else if (light > 205) data[i + 3] = Math.round(255 * (240 - light) / 35)
    }
    const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer()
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
