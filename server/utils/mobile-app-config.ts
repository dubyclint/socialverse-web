import { createError } from 'h3'
import { getServiceClient } from '~/server/utils/supabase-admin'

/**
 * Remote config served to every client (web, PWA, Android, iOS) on launch.
 * Stored in platform_configurations('mobile_app') and edited from the admin settings page,
 * so store-update prompts, maintenance mode and high-risk feature kill switches change
 * without a deploy or app update.
 */
export interface MobileAppConfig {
  min_version: string
  latest_version: string
  store_url_android: string
  store_url_ios: string
  update_message: string
  maintenance: boolean
  maintenance_message: string
  ota_fallback: boolean
  features: { p2p: boolean, live_gifting: boolean, fast_kyc: boolean }
}

export type FeatureFlag = keyof MobileAppConfig['features']

export const DEFAULT_MOBILE_APP_CONFIG: MobileAppConfig = {
  min_version: '',
  latest_version: '',
  store_url_android: 'https://play.google.com/store/apps/details?id=com.viorp.app',
  store_url_ios: '',
  update_message: '',
  maintenance: false,
  maintenance_message: '',
  ota_fallback: true,
  features: { p2p: true, live_gifting: true, fast_kyc: true },
}

const FEATURE_LABELS: Record<FeatureFlag, string> = {
  p2p: 'P2P trading',
  live_gifting: 'Live gifting',
  fast_kyc: 'Fast verification',
}

let cached: { at: number, value: MobileAppConfig } | null = null

export const normalizeMobileAppConfig = (raw: unknown): MobileAppConfig => {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const out: MobileAppConfig = { ...DEFAULT_MOBILE_APP_CONFIG, features: { ...DEFAULT_MOBILE_APP_CONFIG.features } }
  for (const k of ['min_version', 'latest_version', 'store_url_android', 'store_url_ios', 'update_message', 'maintenance_message'] as const) {
    if (typeof src[k] === 'string') out[k] = (src[k] as string).trim().slice(0, 500)
  }
  for (const k of ['maintenance', 'ota_fallback'] as const) {
    if (typeof src[k] === 'boolean') out[k] = src[k] as boolean
  }
  const features = (src.features && typeof src.features === 'object' ? src.features : {}) as Record<string, unknown>
  for (const k of Object.keys(out.features) as FeatureFlag[]) {
    if (typeof features[k] === 'boolean') out.features[k] = features[k] as boolean
  }
  return out
}

export const getMobileAppConfig = async (): Promise<MobileAppConfig> => {
  if (cached && Date.now() - cached.at < 30_000) return cached.value
  try {
    const { data, error } = await getServiceClient().from('platform_configurations')
      .select('config_values').eq('config_key', 'mobile_app').maybeSingle()
    if (error) throw error
    cached = { at: Date.now(), value: normalizeMobileAppConfig(data?.config_values) }
  } catch {
    // Never let a config read take features down; fall back to the last value or defaults.
    cached = { at: Date.now(), value: cached?.value ?? normalizeMobileAppConfig(null) }
  }
  return cached.value
}

export const saveMobileAppConfig = async (value: MobileAppConfig) => {
  const { error } = await getServiceClient().from('platform_configurations')
    .upsert({ config_key: 'mobile_app', config_values: value } as never, { onConflict: 'config_key' })
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  cached = { at: Date.now(), value }
  return value
}

/** Server-side kill switch: hiding a button is not enough, the API must refuse too. */
export const assertFeatureEnabled = async (flag: FeatureFlag) => {
  const config = await getMobileAppConfig()
  if (!config.features[flag]) {
    throw createError({ statusCode: 503, statusMessage: `${FEATURE_LABELS[flag]} is temporarily unavailable. Please try again later.` })
  }
}
