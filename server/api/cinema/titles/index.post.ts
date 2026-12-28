import { requireUser } from '~/server/utils/auth'
import { enforceRateLimit } from '~/server/utils/rate-limit'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { enqueueCinemaProcessing } from '~/server/utils/cinema-process'
import { CINEMA_BUCKET, autoFreeAt, getCinemaSettings, priceFor, requireCinemaCreator } from '~/server/utils/cinema'

const RIGHTS = new Set(['own', 'licensed', 'public_domain'])
const clean = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)
const httpsUrl = (v: unknown) => {
  const u = clean(v, 500)
  if (u && !/^https:\/\//i.test(u)) throw createError({ statusCode: 400, statusMessage: 'Proof must be an https link' })
  return u
}

/** Submits a movie or music video for copyright review; it goes live once an admin approves it. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  await enforceRateLimit(event, 'cinema:create', { limit: 10, windowMs: 60 * 60_000 }, user.id)
  await requireCinemaCreator(user.id)
  const b = await readBody<Record<string, unknown>>(event)
  const kind = b.kind === 'music' ? 'music' : 'movie'
  const title = clean(b.title, 160)
  if (!title) throw createError({ statusCode: 400, statusMessage: 'Add a title' })
  const path = clean(b.video_path, 300)
  if (!path.startsWith(`${user.id}/`)) throw createError({ statusCode: 400, statusMessage: 'Upload the file first' })
  const rights = (b.rights ?? {}) as Record<string, unknown>
  const rightsType = String(rights.type)
  if (!RIGHTS.has(rightsType)) throw createError({ statusCode: 400, statusMessage: 'Choose who owns the rights' })
  if (rightsType === 'licensed' && !clean(rights.license_ref, 300) && !clean(rights.proof_url, 500)) {
    throw createError({ statusCode: 400, statusMessage: 'Licensed content needs a licence reference or proof link' })
  }
  if (b.attest !== true) throw createError({ statusCode: 400, statusMessage: 'Confirm you hold the rights to publish this' })

  const db = getServiceClient()
  const folder = path.slice(0, path.lastIndexOf('/'))
  const { data: files } = await db.storage.from(CINEMA_BUCKET).list(folder, { search: path.slice(folder.length + 1) })
  if (!files?.length) throw createError({ statusCode: 400, statusMessage: 'Upload did not finish; try again' })

  const hash = /^[0-9a-f]{64}$/.test(String(b.content_hash)) ? String(b.content_hash) : null
  if (hash) {
    const { data: dupe } = await db.from('media_titles' as never).select('id, creator_id').eq('content_hash', hash).neq('status', 'rejected').maybeSingle()
    if (dupe) throw createError({ statusCode: 409, statusMessage: (dupe as { creator_id: string }).creator_id === user.id ? 'You already uploaded this file' : 'This file is already published by another creator' })
  }
  const s = await getCinemaSettings()
  const access = ['free', 'subscription', 'paid'].includes(String(b.access)) ? String(b.access) : 'free'
  const { margin, price } = priceFor(s, kind, Number(b.margin_pct) || 0)
  const genres = (Array.isArray(b.genres) ? b.genres : []).map(g => clean(g, 30).toLowerCase()).filter(Boolean).slice(0, 6)
  const poster = clean(b.poster_url, 600)

  const { data, error } = await db.from('media_titles' as never).insert({
    creator_id: user.id, kind, title,
    description: clean(b.description, 4000) || null,
    credits: clean(b.credits, 300) || null,
    genres,
    language: clean(b.language, 8).toLowerCase() || null,
    country: clean(b.country, 2).toUpperCase() || null,
    age_rating: ['all', '13', '16', '18'].includes(String(b.age_rating)) ? String(b.age_rating) : 'all',
    duration_s: Math.max(0, Math.round(Number(b.duration_s) || 0)) || null,
    video_path: path,
    poster_url: /^https:\/\//.test(poster) ? poster : null,
    content_hash: hash,
    file_size: Math.max(0, Number(b.file_size) || 0) || null,
    access,
    allow_sound_reuse: kind === 'music' && b.allow_sound_reuse === true,
    margin_pct: margin,
    price_pew: access === 'paid' ? price : 0,
    auto_free_at: access === 'free' ? null : autoFreeAt(s, b.auto_free_months),
    rights: {
      type: rightsType, owner: clean(rights.owner, 200), license_ref: clean(rights.license_ref, 300),
      territories: clean(rights.territories, 200) || 'worldwide', proof_url: httpsUrl(rights.proof_url),
      code: clean(rights.code, 40), attested_at: new Date().toISOString(), attested_by: user.id
    }
  } as never).select('id').single()
  if (error) throw createError({ statusCode: 500, statusMessage: 'Not saved, try again' })
  const id = (data as { id: string }).id
  enqueueCinemaProcessing(id)
  return { id, status: 'pending_review' }
})
