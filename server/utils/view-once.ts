import type { SupabaseClient } from '@supabase/supabase-js'

export const VIEW_ONCE_BUCKET = 'chat-view-once'
/** Signed URL lifetime: long enough for a photo to load or a status-length video to stream, then useless. */
export const VIEW_ONCE_URL_SECONDS = { image: 30, video: 120 } as const
/** Unopened View Once media is burned after this long, like WhatsApp. */
const UNOPENED_TTL_MS = 14 * 24 * 3600_000

export interface ViewOnceMeta { path: string | null, kind: 'image' | 'video' }

export const viewOnceOf = (metadata: unknown): ViewOnceMeta | null => {
  const v = (metadata as { view_once?: ViewOnceMeta } | null)?.view_once
  return v && (v.kind === 'image' || v.kind === 'video') ? v : null
}

/** Deletes the file and forgets its path; the message stays as an "Opened" bubble. */
export const burnViewOnce = async (db: SupabaseClient, id: string, metadata: unknown) => {
  const v = viewOnceOf(metadata)
  if (v?.path) await db.storage.from(VIEW_ONCE_BUCKET).remove([v.path])
  await db.from('chat_messages').update({
    view_once_burned_at: new Date().toISOString(),
    metadata: { ...(metadata as object ?? {}), view_once: { kind: v?.kind ?? 'image', path: null } }
  }).eq('id', id)
}

/** Burns media whose viewing window is over, and media nobody opened within 14 days. */
export const sweepViewOnce = async (db: SupabaseClient) => {
  const now = new Date()
  const stale = new Date(now.getTime() - UNOPENED_TTL_MS).toISOString()
  const { data } = await db.from('chat_messages')
    .select('id, metadata')
    .eq('is_view_once', true)
    .is('view_once_burned_at', null)
    .or(`view_once_burn_at.lte.${now.toISOString()},created_at.lte.${stale}`)
    .limit(200)
  for (const row of data ?? []) await burnViewOnce(db, row.id, row.metadata).catch(() => undefined)
  return data?.length ?? 0
}
