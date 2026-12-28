import { createHmac, timingSafeEqual } from 'node:crypto'

const secret = () => {
  const base = process.env.CINEMA_HLS_SECRET || process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  if (!base) throw createError({ statusCode: 503, statusMessage: 'Streaming unavailable' })
  return `cinema-hls:${base}`
}
const sign = (payload: string) => createHmac('sha256', secret()).update(payload).digest('base64url').slice(0, 32)

/** Opaque playback token: the HLS URLs carry it instead of a session, so hls.js and native players need no headers. */
export const hlsToken = (titleId: string, ttlSeconds: number) => {
  const payload = `${titleId}.${Math.floor(Date.now() / 1000) + ttlSeconds}`
  return `${payload}.${sign(payload)}`
}

export const readHlsToken = (token: string) => {
  const [id, exp, sig] = token.split('.')
  if (!id || !exp || !sig || !/^[0-9a-f-]{36}$/i.test(id)) return null
  const expected = Buffer.from(sign(`${id}.${exp}`))
  const given = Buffer.from(sig)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  const expiresAt = Number(exp)
  if (!(expiresAt * 1000 > Date.now())) return null
  return { titleId: id, expiresAt }
}
