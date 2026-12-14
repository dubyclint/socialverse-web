// stores/user.ts
import { useStaff } from '~/composables/useStaff'
import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import type { Profile } from '~/types/profile'
import type { AuthUser, CallRecord } from '~/types/user'
import { authService } from '~/services/authService'
import { profileService } from '~/services/profileService'
import { useProfileStore } from '~/stores/profile'

const PROFILE_CACHE = 'viorp.profile.'
/** Last profile seen on this device for that account, shown instantly while a fresh copy loads. */
const readCachedProfile = (uid?: string | null): Profile | null => {
  if (!import.meta.client || !uid) return null
  try {
    const cached = JSON.parse(localStorage.getItem(PROFILE_CACHE + uid) || 'null') as Profile | null
    return cached?.user_id === uid ? cached : null
  } catch { return null }
}
import { useSupabaseUser, useSupabaseClient, useSupabaseSession } from '#imports'

export const useUserStore = defineStore('user', () => {
  const supabaseUser = useSupabaseUser()
  const supabaseSession = useSupabaseSession()
  const supabase = useSupabaseClient()

  const user = ref<AuthUser | null>(null)
  const profile = ref<Profile | null>(null)
  const isLoading = ref(false)
  const error = ref<string | null>(null)
  const rememberMe = ref(false)

  // Derived from the live Supabase session so it is populated on cookie-restored
  // sessions too, not just on an explicit sign-in. Only cross-origin consumers
  // (Socket.IO) need it — same-origin `/api/*` calls authenticate via the cookie.
  const token = computed<string | null>(() => supabaseSession.value?.access_token ?? null)
  const posts = ref<any[]>([])
  const notifications = ref<any[]>([])
  const callHistory = ref<CallRecord[]>([])

  const userId = computed<string | null>(() => user.value?.id || profile.value?.user_id || supabaseUser.value?.id || null)
  const isAuthenticated = computed<boolean>(() => !!user.value || !!supabaseUser.value)

  const userDisplayName = computed<string>(() =>
    user.value?.full_name ||
    user.value?.username ||
    profile.value?.full_name ||
    profile.value?.username ||
    supabaseUser.value?.email ||
    'User'
  )

  const userInitials = computed<string>(() =>
    userDisplayName.value
      .split(' ')
      .map((part: string) => part.charAt(0))
      .join('')
      .slice(0, 2)
      .toUpperCase()
  )

  const userAvatar = computed<string | null>(() =>
    user.value?.avatar ||
    user.value?.avatar_url ||
    profile.value?.avatar_url ||
    null
  )

  const userEmail = computed<string | null>(() =>
    user.value?.email || profile.value?.email || supabaseUser.value?.email || null
  )

  const isEmailVerified = computed<boolean>(() => !!user.value?.email_confirmed_at || !!supabaseUser.value?.email_confirmed_at)

  const setUser = (payload: Partial<AuthUser> | null): void => {
    if (payload === null) {
      user.value = null
      return
    }
    user.value = { ...(user.value ?? {}), ...payload } as AuthUser
  }

  const updateProfile = (input: Partial<Profile>): void => {
    const base = profile.value ?? ({ user_id: user.value?.id || supabaseUser.value?.id || '' } as Profile)
    profile.value = { ...base, ...input }
  }

  const setError = (val: string | null) => { error.value = val }
  const setRememberMe = (val: boolean) => { rememberMe.value = val }

  const signIn = async (email: string, password: string) => {
    isLoading.value = true
    error.value = null
    try {
      const result = await authService.signIn(email, password)
      if (result.error) throw result.error
      const data = result.data as { user?: AuthUser | null, session?: { access_token?: string } | null } | null

      user.value = (data?.user as AuthUser) || (supabaseUser.value as unknown as AuthUser) || null
      // A password was just entered, so the wallet is not locked.
      useWalletLock().clear()

      // Profile comes back with the login response; otherwise show the cached one and fetch
      // with the new token directly (cookies/storage may not have caught up yet).
      const bundled = (result as { profile?: Profile | null }).profile
      if (bundled) profile.value = bundled
      else {
        hydrateCachedProfile(user.value?.id)
        // Not awaited: an MFA account can't load it until the code is entered, and sign-in's finish() waits when needed.
        void profileService.getMeWithRetry(data?.session?.access_token || undefined)
          .then((p) => { profile.value = p })
          .catch(() => { /* feed keeps the cached profile and retries quietly */ })
      }

      return { success: true }
    } catch (err: any) {
      error.value = err?.message || 'Sign in failed'
      return { success: false, message: error.value }
    } finally {
      isLoading.value = false
    }
  }

  // Local-first: persist every fresh profile and share it with the profile store (route guards).
  watch(profile, (p) => {
    if (!import.meta.client || !p?.user_id) return
    try { localStorage.setItem(PROFILE_CACHE + p.user_id, JSON.stringify(p)) } catch { /* storage full */ }
    useProfileStore().setProfile(p)
  })

  const hydrateCachedProfile = (uid?: string | null) => {
    if (profile.value?.user_id && profile.value.user_id !== uid) profile.value = null
    profile.value ??= readCachedProfile(uid)
  }

  const fetchProfile = async (token?: string): Promise<void> => {
    try {
      profile.value = await profileService.getMeWithRetry(token)
    } catch (err: any) {
      error.value = err?.message || 'Failed to load profile'
      throw err
    }
  }

  const refreshProfile = async (): Promise<void> => {
    await fetchProfile()
  }

  const logout = async (): Promise<void> => {
    try {
      await supabase.auth.signOut()
    } catch (err) {
      console.warn('[UserStore] Provider sign-out failed, clearing local state anyway:', err)
    }
    if (import.meta.client && user.value?.id) {
      try { localStorage.removeItem(PROFILE_CACHE + user.value.id) } catch { /* storage unavailable */ }
    }
    user.value = null
    profile.value = null
    useStaff().reset()
    posts.value = []
    notifications.value = []
  }

  const initializeSession = async (): Promise<void> => {
    isLoading.value = true
    try {
      if (supabaseUser.value) {
        user.value = supabaseUser.value as unknown as AuthUser
        hydrateCachedProfile(user.value?.id)
        try {
          profile.value = await profileService.getMeWithRetry()
        } catch { /* keep the cached profile */ }
      } else {
        const { data } = await authService.getSession()
        const session = (data as { session?: { user: AuthUser } | null } | null)?.session
        if (session) {
          user.value = session.user
          hydrateCachedProfile(session.user?.id)
          try {
            profile.value = await profileService.getMeWithRetry()
          } catch { /* keep the cached profile */ }
        }
      }
    } catch (err: any) {
      error.value = err?.message || 'Failed to initialize session'
    } finally {
      isLoading.value = false
    }
  }

  const isTokenExpired = (): boolean => {
    const expiresAt = supabaseSession.value?.expires_at
    if (!expiresAt) return false
    return expiresAt * 1000 <= Date.now()
  }

  const refreshToken = async (): Promise<void> => {
    await initializeSession()
  }

  const signUp = async (
    email: string,
    password: string,
    options?: { data?: Record<string, unknown> }
  ): Promise<{ success: boolean; message?: string; user?: AuthUser | null }> => {
    isLoading.value = true
    error.value = null
    try {
      const { data, error: authErr } = await authService.signUp(email, password, options)
      if (authErr) throw authErr
      user.value = (data?.user as AuthUser | null) ?? null
      return { success: true, user: user.value }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign up failed'
      error.value = message
      return { success: false, message }
    } finally {
      isLoading.value = false
    }
  }

  return {
    user,
    profile,
    isLoading,
    error,
    rememberMe,
    token,
    posts,
    notifications,
    callHistory,
    userId,
    isAuthenticated,
    userDisplayName,
    userInitials,
    userAvatar,
    userEmail,
    isEmailVerified,
    setError,
    setRememberMe,
    setUser,
    updateProfile,
    signIn,
    signUp,
    fetchProfile,
    refreshProfile,
    logout,
    initializeSession,
    isTokenExpired,
    refreshToken
  }
})
