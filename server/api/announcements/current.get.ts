import { getServiceClient } from '~/server/utils/supabase-admin'
import { removeResponseHeader } from 'h3'

const loadCurrentAnnouncement = defineCachedFunction(async () => {
  const now = new Date().toISOString()
  const { data, error } = await getServiceClient().from('announcements' as never)
    .select('id, title, message, level, link_url, starts_at')
    .eq('active', true).lte('starts_at', now).or(`ends_at.is.null,ends_at.gt.${now}`)
    .order('starts_at', { ascending: false }).limit(1)
  if (error) throw createError({ statusCode: 502, statusMessage: 'Could not load the current announcement' })
  return { announcement: (data as unknown[] | null)?.[0] ?? null }
}, { name: 'current-announcement', maxAge: 30, swr: false })

/** The newest live announcement, cached briefly at the origin and edge. Public. */
export default defineEventHandler(async (event) => {
  const result = await loadCurrentAnnouncement()
  removeResponseHeader(event, 'Pragma')
  removeResponseHeader(event, 'Expires')
  setHeader(event, 'Cache-Control', 'public, max-age=15, s-maxage=30')
  return result
})
