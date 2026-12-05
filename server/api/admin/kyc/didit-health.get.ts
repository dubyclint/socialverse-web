import { requireStaff } from '~/server/utils/staff'
import { getDiditConfig } from '~/server/utils/didit'

/** KYC staff: is Didit fully configured, and does the workflow exist in this Didit account? */
export default defineEventHandler(async (event) => {
  await requireStaff(event, 'verification')
  const cfg = getDiditConfig()
  if (!cfg.ready) return { ready: false, missing: cfg.missing, workflowFound: null }
  // A session-list call validates the key; workflow existence is only provable by creating a session, so report the key check.
  const res = await fetch('https://verification.didit.me/v3/sessions/?limit=1', { headers: { 'x-api-key': cfg.apiKey } }).catch(() => null)
  return {
    ready: true,
    missing: cfg.missing,
    apiKeyValid: res ? res.status !== 401 && res.status !== 403 : null,
    workflowId: `${cfg.workflowId.slice(0, 8)}…`
  }
})
