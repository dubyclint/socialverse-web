import { requireStaff } from '~/server/utils/staff'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { CINEMA_BUCKET, getCinemaSettings } from '~/server/utils/cinema'

/** Admin: cinema settings, copyright review queue, open claims and totals. */
export default defineEventHandler(async (event) => {
  await requireStaff(event, 'compliance')
  const db = getServiceClient()
  const [settings, { data: queue }, { data: claims }, { data: live }, { data: held }] = await Promise.all([
    getCinemaSettings(),
    db.from('media_titles' as never).select('id, creator_id, kind, title, credits, genres, language, access, price_pew, video_path, poster_url, rights, content_hash, created_at, hls_status, copyright_match').eq('status', 'pending_review').order('created_at').limit(50),
    db.from('media_claims' as never).select('id, title_id, claimant_id, reason, evidence_url, created_at, media_titles(title, kind, status)').eq('status', 'open').order('created_at').limit(50),
    db.from('media_titles' as never).select('id, title, kind, status, plays, unlocks, revenue_pew').in('status', ['published', 'taken_down']).order('revenue_pew', { ascending: false }).limit(50),
    db.from('media_earnings' as never).select('amount').eq('status', 'held')
  ])
  const q = (queue ?? []) as { video_path: string, creator_id: string }[]
  const ids = [...new Set(q.map(x => x.creator_id))]
  const { data: people } = ids.length ? await db.from('user').select('user_id, username').in('user_id', ids) : { data: [] }
  const names = new Map((people ?? []).map(p => [p.user_id, p.username]))
  const withPreview = await Promise.all(q.map(async x => ({
    ...x, username: names.get(x.creator_id) ?? null,
    preview: (await db.storage.from(CINEMA_BUCKET).createSignedUrl(x.video_path, 3600)).data?.signedUrl ?? null
  })))
  return {
    settings, queue: withPreview, claims: claims ?? [], titles: live ?? [],
    escrow_held: ((held ?? []) as { amount: number }[]).reduce((a, r) => a + Number(r.amount), 0)
  }
})
