import { readBody } from 'h3'
import { requireStaff, logStaffAction } from '~/server/utils/staff'
import { getMobileAppConfig, normalizeMobileAppConfig, saveMobileAppConfig } from '~/server/utils/mobile-app-config'

/** Control dashboard: store-update versions, maintenance mode, OTA fallback and feature kill switches. */
export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'admin')
  const body = await readBody<Record<string, unknown>>(event)
  const current = await getMobileAppConfig()
  const next = normalizeMobileAppConfig({ ...current, ...body, features: { ...current.features, ...(body?.features as object ?? {}) } })
  for (const k of ['min_version', 'latest_version'] as const) {
    if (next[k] && !/^\d+\.\d+\.\d+$/.test(next[k])) throw createError({ statusCode: 400, statusMessage: `${k} must look like 1.2.3` })
  }
  // The prompt needs somewhere to send users; Android is the shipped platform.
  if (next.min_version && !/^https:\/\//.test(next.store_url_android)) {
    throw createError({ statusCode: 400, statusMessage: 'Set the Google Play URL before setting a minimum version' })
  }
  const saved = await saveMobileAppConfig(next)
  await logStaffAction(staff.id, 'app_config_update', 'config', 'mobile_app', { before: current, after: saved }).catch(() => {})
  return saved
})
