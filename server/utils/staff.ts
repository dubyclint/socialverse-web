import { createError, type H3Event } from 'h3'
import { requireUser } from '~/server/utils/auth'
import { getServiceClient } from '~/server/utils/supabase-admin'
import { STAFF_PERMISSION_KEYS, type RestrictionKey, type StaffPermission } from '~/utils/staff-permissions'

export interface StaffContext {
  id: string
  /** staff = a regular account holding delegated roles (staff_roles) or the moderator app role. */
  role: 'admin' | 'manager' | 'staff'
  permissions: string[]
  roles?: string[]
}

/** Sections each delegated staff role (staff_roles) unlocks. */
export const STAFF_ROLE_PERMISSIONS: Record<string, StaffPermission[]> = {
  p2p_admin: ['p2p', 'support'],
  dispute_decider: ['p2p', 'support'],
  support_manager: ['support', 'p2p'],
  support_agent: ['support']
}
const MODERATOR_PERMISSIONS: StaffPermission[] = ['compliance']

export const loadStaff = async (userId: string): Promise<StaffContext | null> => {
  const db = getServiceClient()
  const [{ data }, { data: roleRows }] = await Promise.all([
    db.from('user').select('role, manager_permissions').eq('user_id', userId).maybeSingle(),
    db.from('staff_roles' as never).select('role').eq('user_id', userId)
  ])
  const row = data as { role?: string | null, manager_permissions?: string[] | null } | null
  const roles = ((roleRows ?? []) as unknown as { role: string }[]).map(r => r.role)
  if (row?.role === 'admin') return { id: userId, role: 'admin', permissions: [...STAFF_PERMISSION_KEYS], roles }
  const delegated = new Set<string>([
    ...roles.flatMap(r => STAFF_ROLE_PERMISSIONS[r] ?? []),
    ...(row?.role === 'moderator' ? MODERATOR_PERMISSIONS : [])
  ])
  if (row?.role === 'manager') {
    const granted = (row.manager_permissions ?? []).filter(p => STAFF_PERMISSION_KEYS.includes(p))
    return { id: userId, role: 'manager', permissions: [...new Set([...granted, ...delegated])], roles }
  }
  if (delegated.size) return { id: userId, role: 'staff', permissions: [...delegated], roles }
  return null
}

/** Admins pass every check; managers only for permissions an admin granted them. */
export const requireStaff = async (event: H3Event, permission?: StaffPermission | 'admin'): Promise<StaffContext> => {
  const user = await requireUser(event)
  const staff = await loadStaff(user.id)
  if (!staff) throw createError({ statusCode: 403, statusMessage: 'Staff access required' })
  if (permission === 'admin' && staff.role !== 'admin') {
    throw createError({ statusCode: 403, statusMessage: 'Admin access required' })
  }
  if (permission && permission !== 'admin' && !staff.permissions.includes(permission)) {
    throw createError({ statusCode: 403, statusMessage: 'You do not have permission for this section' })
  }
  return staff
}

export const logStaffAction = async (
  staffId: string,
  action: string,
  targetType: string,
  targetId: string,
  details: Record<string, unknown> = {}
) => {
  await getServiceClient().from('admin_actions').insert({
    admin_id: staffId,
    action,
    target_type: targetType,
    target_id: targetId,
    details: details as never
  })
}

interface AccountState {
  is_banned: boolean | null
  banned_until: string | null
  ban_reason: string | null
  restrictions: Record<string, unknown> | null
}

const loadAccountState = async (userId: string): Promise<AccountState | null> => {
  const { data } = await getServiceClient()
    .from('user')
    .select('is_banned, banned_until, ban_reason, restrictions')
    .eq('user_id', userId)
    .maybeSingle()
  return data as AccountState | null
}

export const isBanActive = (state: Pick<AccountState, 'is_banned' | 'banned_until'> | null): boolean =>
  Boolean(state?.is_banned) && (!state?.banned_until || new Date(state.banned_until).getTime() > Date.now())

const banCache = new Map<string, { banned: boolean, until: string | null, at: number }>()

/** Call after staff change an account's ban state so this instance applies it immediately. */
export const forgetBanState = (userId: string) => { banCache.delete(userId) }

/** Throws 403 for a suspended account (30 s cache). Used by the API gate for every write. */
export const assertNotBanned = async (userId: string): Promise<void> => {
  let hit = banCache.get(userId)
  if (!hit || Date.now() - hit.at > 30_000) {
    const state = await loadAccountState(userId)
    hit = { banned: isBanActive(state), until: state?.banned_until ?? null, at: Date.now() }
    banCache.set(userId, hit)
    if (banCache.size > 5000) banCache.delete(banCache.keys().next().value as string)
  }
  if (hit.banned) {
    throw createError({ statusCode: 403, statusMessage: `Your account is suspended${hit.until ? ` until ${new Date(hit.until).toUTCString()}` : ''}.` })
  }
}

/** Throws 403 when the account is banned or the feature is restricted by staff. */
export const assertAllowed = async (userId: string, feature: RestrictionKey): Promise<void> => {
  const state = await loadAccountState(userId)
  if (isBanActive(state)) {
    const until = state?.banned_until ? ` until ${new Date(state.banned_until).toUTCString()}` : ''
    throw createError({ statusCode: 403, statusMessage: `Your account is suspended${until}.` })
  }
  const entry = state?.restrictions?.[feature] as { until?: string | null } | boolean | undefined
  if (!entry) return
  const until = typeof entry === 'object' ? entry.until : null
  if (until && new Date(until).getTime() <= Date.now()) return
  throw createError({
    statusCode: 403,
    statusMessage: `This feature is restricted on your account${until ? ` until ${new Date(until).toUTCString()}` : ''}.`
  })
}
