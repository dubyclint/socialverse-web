import { requireAdmin } from '~/server/gateway/auth/auth-utils'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { verifyCloudflareStream } from '~/server/utils/streaming/cloudflare'
import type { StreamingConfig } from '~/server/api/stream/[id]/transport.get'

export default defineEventHandler(async (event): Promise<{ success: boolean }> => {
  await requireAdmin(event)
  const body = await readBody<Partial<StreamingConfig>>(event)

  const provider: StreamingConfig['provider'] =
    body.provider === 'whip' || body.provider === 'cloudflare' ? body.provider : 'mesh'
  const ingest = (body.whip_ingest_url ?? '').trim()
  const playback = (body.whep_playback_url ?? '').trim()

  if (provider === 'whip' && (!ingest || !playback)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'A media server needs both a WHIP ingest URL and a WHEP playback URL'
    })
  }

  if (provider === 'cloudflare') {
    const check = await verifyCloudflareStream(true)
    if (!check.ok) {
      const detail = check.checks.map(c => `${c.variable}: ${c.result}`).join(' · ')
      throw createError({ statusCode: 400, statusMessage: detail ? `${check.message} (${detail})` : check.message })
    }
  }

  const values: StreamingConfig = {
    provider,
    whip_ingest_url: ingest,
    whep_playback_url: playback,
    bearer_token: (body.bearer_token ?? '').trim()
  }

  // getServiceClient reads the key at runtime; the module's service role is baked in at build time.
  const { error } = await getServiceClient()
    .from('platform_configurations')
    .upsert({
      config_key: 'streaming',
      config_values: values as never,
      updated_at: new Date().toISOString()
    }, { onConflict: 'config_key' })

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  return { success: true }
})
