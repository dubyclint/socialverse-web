import { createClient } from '@supabase/supabase-js'
import { createError } from 'h3'
import { getServiceClient } from '~/server/utils/supabase-admin'

export const USERNAME_RE = /^[a-z0-9_.]{3,30}$/

export const normaliseUsername = (value: string): string => value.trim().replace(/^@/, '').toLowerCase()

const STATUS_BY_SQLSTATE: Record<string, number> = {
  '22023': 400,
  '23505': 409,
  '54000': 429,
  P0002: 404
}

/** Re-authenticate with the account password before a sensitive identity change. */
export const verifyPassword = async (email: string | null, password: string | undefined): Promise<void> => {
  if (!email || !password) {
    throw createError({ statusCode: 401, statusMessage: 'Enter your current password to change your username' })
  }
  const config = useRuntimeConfig()
  const url = config.public.supabaseUrl
  const anonKey = config.public.supabaseKey
  if (!url || !anonKey) throw createError({ statusCode: 500, statusMessage: 'Supabase is not configured' })

  const verifier = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
  })
  const { error } = await verifier.auth.signInWithPassword({ email, password })
  if (error) throw createError({ statusCode: 401, statusMessage: 'Current password is incorrect' })
  await verifier.auth.signOut({ scope: 'local' })
}

/** Apply a username change through the rate-limited, history-keeping RPC. */
export const changeUsername = async (userId: string, username: string): Promise<string> => {
  const { data, error } = await getServiceClient().rpc('change_username', { p_user: userId, p_new: username })
  if (error) {
    throw createError({ statusCode: STATUS_BY_SQLSTATE[error.code] ?? 500, statusMessage: error.message })
  }
  return data
}

export const USERNAME_LOCK_DAYS = 180

const nextUsernameChangeAt = async (userId: string): Promise<Date | null> => {
  const db = getServiceClient()
  const [{ data: row }, { data: last }] = await Promise.all([
    db.from('user').select('username_changed_at').eq('user_id', userId).maybeSingle(),
    db.from('username_history' as never).select('changed_at').eq('user_id', userId)
      .order('changed_at', { ascending: false }).limit(1).maybeSingle()
  ])
  const stamps = [row?.username_changed_at, (last as { changed_at?: string } | null)?.changed_at]
    .filter((v): v is string => !!v).map(v => new Date(v).getTime())
  if (!stamps.length) return null
  const next = new Date(Math.max(...stamps) + USERNAME_LOCK_DAYS * 86_400_000)
  return next > new Date() ? next : null
}

const assertUsernameWindow = async (userId: string): Promise<void> => {
  const next = await nextUsernameChangeAt(userId)
  if (next) {
    throw createError({
      statusCode: 429,
      statusMessage: `You can change your username again on ${next.toDateString()}`,
      data: { next_allowed_at: next.toISOString() }
    })
  }
}

export interface UsernameRequest {
  id: string
  user_id: string
  old_username: string
  new_username: string
  status: 'pending' | 'approved' | 'rejected'
  review_note: string | null
  reviewed_at: string | null
  created_at: string
}

const requests = () => getServiceClient().from('username_change_requests' as never)

export const pendingUsernameRequest = async (userId: string): Promise<UsernameRequest | null> => {
  const { data } = await requests().select('*').eq('user_id', userId).eq('status', 'pending').maybeSingle()
  return (data as UsernameRequest | null) ?? null
}

/** Queue a username change for staff approval; usernames never change directly from the profile form. */
export const requestUsernameChange = async (userId: string, oldUsername: string, newUsername: string): Promise<UsernameRequest> => {
  if (!USERNAME_RE.test(newUsername)) {
    throw createError({ statusCode: 400, statusMessage: 'Username must be 3-30 characters: letters, numbers, underscore or dot' })
  }
  if (await pendingUsernameRequest(userId)) {
    throw createError({ statusCode: 409, statusMessage: 'You already have a username change waiting for approval' })
  }
  await assertUsernameWindow(userId)
  const { data: free, error: freeError } = await getServiceClient().rpc('username_is_free' as never, { p_username: newUsername, p_user: userId } as never)
  if (freeError) throw createError({ statusCode: 500, statusMessage: 'Could not check that username' })
  if (!free) throw createError({ statusCode: 409, statusMessage: 'Username already taken' })

  const { data, error } = await requests()
    .insert({ user_id: userId, old_username: oldUsername, new_username: newUsername } as never)
    .select('*').single()
  if (error) {
    if (error.code === '23505') throw createError({ statusCode: 409, statusMessage: 'You already have a username change waiting for approval' })
    throw createError({ statusCode: 500, statusMessage: 'Could not submit your username change' })
  }
  return data as UsernameRequest
}

/** Staff decision on a pending request. Approval applies the change through change_username. */
export const reviewUsernameRequest = async (
  requestId: string,
  staffId: string,
  action: 'approve' | 'reject',
  note: string | null
): Promise<UsernameRequest> => {
  const { data: claimed } = await requests()
    .update({ status: action === 'approve' ? 'approved' : 'rejected', review_note: note, reviewed_by: staffId, reviewed_at: new Date().toISOString() } as never)
    .eq('id', requestId).eq('status', 'pending')
    .select('*').maybeSingle()
  const request = claimed as UsernameRequest | null
  if (!request) throw createError({ statusCode: 409, statusMessage: 'This request was already reviewed' })
  if (action === 'reject') return request

  try {
    await assertUsernameWindow(request.user_id)
    await changeUsername(request.user_id, request.new_username)
  } catch (err) {
    await requests().update({ status: 'pending', review_note: null, reviewed_by: null, reviewed_at: null } as never).eq('id', requestId)
    throw err
  }
  return request
}
