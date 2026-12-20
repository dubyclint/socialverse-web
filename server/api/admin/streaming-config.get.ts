import { requireAdmin } from '~/server/gateway/auth/auth-utils'
import { loadConfig } from '~/server/utils/platform-config'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { verifyCloudflareStream } from '~/server/utils/streaming/cloudflare'
import { DEFAULT_STREAMING } from '~/server/api/stream/[id]/transport.get'
import type { StreamingConfig } from '~/server/api/stream/[id]/transport.get'

import type { CloudflareCheck } from '~/server/utils/streaming/cloudflare'

interface StreamingStatus { cloudflareConfigured: boolean, cloudflareMessage: string, cloudflareChecks: CloudflareCheck[], turnConfigured: boolean }

export default defineEventHandler(async (event): Promise<{ success: boolean, data: StreamingConfig, status: StreamingStatus }> => {
  await requireAdmin(event)
  const cfg = useRuntimeConfig(event)
  const env = (key: string, fallback: unknown) => String(fallback || process.env[key] || '')
  const [data, cloudflare] = await Promise.all([
    loadConfig(getServiceClient(), 'streaming', DEFAULT_STREAMING),
    verifyCloudflareStream(getQuery(event).recheck === '1')
  ])
  return {
    success: true,
    data,
    status: {
      cloudflareConfigured: cloudflare.ok,
      cloudflareMessage: cloudflare.message,
      cloudflareChecks: cloudflare.checks,
      turnConfigured: Boolean((env('CLOUDFLARE_TURN_KEY_ID', cfg.cloudflareTurnKeyId) && env('CLOUDFLARE_TURN_API_TOKEN', cfg.cloudflareTurnApiToken)) || (env('TURN_URLS', cfg.turnUrls) && env('TURN_USERNAME', cfg.turnUsername)))
    }
  }
})
