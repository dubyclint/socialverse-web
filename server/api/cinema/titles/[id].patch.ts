import { requireUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { autoFreeAt, getCinemaSettings, loadTitle, priceFor } from '~/server/utils/cinema'

/**
 * Owner edits: details, access, price margin, and the auto-free date
 * (`auto_free: { action: 'reset' | 'extend' | 'never', months }`).
 */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const t = await loadTitle(String(getRouterParam(event, 'id')))
  if (t.creator_id !== user.id) throw createError({ statusCode: 403, statusMessage: 'Only the creator can edit this title' })
  if (t.status === 'taken_down') throw createError({ statusCode: 403, statusMessage: 'This title was taken down' })
  const b = await readBody<Record<string, unknown>>(event)
  const s = await getCinemaSettings()
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (typeof b.title === 'string' && b.title.trim()) patch.title = b.title.trim().slice(0, 160)
  if (typeof b.description === 'string') patch.description = b.description.trim().slice(0, 4000) || null
  if (typeof b.credits === 'string') patch.credits = b.credits.trim().slice(0, 300) || null
  if (Array.isArray(b.genres)) patch.genres = b.genres.map(g => String(g).trim().toLowerCase().slice(0, 30)).filter(Boolean).slice(0, 6)
  const access = ['free', 'subscription', 'paid'].includes(String(b.access)) ? String(b.access) : t.access
  patch.access = access
  if (b.access !== undefined || b.margin_pct !== undefined) {
    const { margin, price } = priceFor(s, t.kind, b.margin_pct !== undefined ? Number(b.margin_pct) || 0 : Number(t.margin_pct))
    patch.margin_pct = margin
    patch.price_pew = access === 'paid' ? price : 0
  }
  const af = b.auto_free as { action?: string, months?: number } | undefined
  if (access === 'free') patch.auto_free_at = null
  else if (af?.action === 'never') patch.auto_free_at = null
  else if (af?.action === 'reset') patch.auto_free_at = autoFreeAt(s, af.months)
  else if (af?.action === 'extend') {
    const from = t.auto_free_at && new Date(t.auto_free_at).getTime() > Date.now() ? new Date(t.auto_free_at) : new Date()
    const months = Math.min(Math.max(Math.round(Number(af.months) || 0), 1), s.auto_free_max_months)
    from.setMonth(from.getMonth() + months)
    const cap = new Date(); cap.setMonth(cap.getMonth() + s.auto_free_max_months)
    patch.auto_free_at = (from > cap ? cap : from).toISOString()
  }
  const { error } = await getServiceClient().from('media_titles' as never).update(patch as never).eq('id', t.id)
  if (error) throw createError({ statusCode: 500, statusMessage: 'Not saved' })
  return { ok: true, price_pew: patch.price_pew, auto_free_at: patch.auto_free_at ?? t.auto_free_at }
})
