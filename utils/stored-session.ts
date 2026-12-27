/**
 * True when supabase-js still holds a refreshable session in localStorage (native shells).
 * A refresh that fails on a bad network keeps this, so the user is still signed in.
 */
export const hasStoredSession = (): boolean => {
  if (!import.meta.client) return false
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i)
      if (!key || !/^sb-.+-auth-token$/.test(key)) continue
      const raw = window.localStorage.getItem(key)
      if (raw && JSON.parse(raw)?.refresh_token) return true
    }
  } catch {
    /* storage unavailable */
  }
  return false
}
