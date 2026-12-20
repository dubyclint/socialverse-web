// services/authService.ts
import type { Profile } from '~/types/profile'
export const authService = {
  async getSession() {
    const client = useSupabaseClient()
    return await client.auth.getSession()
  },

  /** Signs in through the server so account lockout and IP rate limits apply, then adopts the session. */
  async signIn(email: string, password: string) {
    const client = useSupabaseClient()
    const failed = (message: string) => ({ data: { user: null, session: null }, error: new Error(message), profile: null })
    let reply: { access_token: string, refresh_token: string, profile?: Profile | null }
    try {
      // Mobile networks drop connections; a dropped or 5xx sign-in is safe to send again.
      reply = await $fetch('/api/auth/login', {
        method: 'POST',
        body: { email, password },
        timeout: 20_000,
        retry: 2,
        retryDelay: 800,
        retryStatusCodes: [408, 425, 500, 502, 503, 504]
      })
    } catch (err) {
      return failed(signInErrorMessage(err))
    }
    const { profile, ...tokens } = reply
    const adopt = () => client.auth.setSession(tokens)
      .catch((e: unknown) => ({ data: { user: null, session: null }, error: e as Error }))
    let session = await adopt()
    if (session.error) {
      // A stale session left on the device (or a held auth lock) can refuse the new one: drop it locally and retry.
      await client.auth.signOut({ scope: 'local' }).catch(() => undefined)
      session = await adopt()
    }
    if (session.error) return failed(`Signed in, but this device could not keep the session (${session.error.message || 'unknown error'}). Please try again.`)
    return { ...session, profile: profile ?? null }
  },


  async signUp(email: string, password: string, options?: { data?: Record<string, unknown> }) {
    const client = useSupabaseClient()
    return await client.auth.signUp({ email, password, options })
  },

  async signOut() {
    const client = useSupabaseClient()
    return await client.auth.signOut()
  }
}

/** The server's own message when there is one; otherwise say what actually went wrong instead of a bare "failed". */
const signInErrorMessage = (err: unknown): string => {
  const e = err as { data?: { statusMessage?: string } | string, statusMessage?: string, response?: { status?: number }, statusCode?: number, message?: string, name?: string }
  const fromServer = (typeof e?.data === 'object' && e.data?.statusMessage) || e?.statusMessage
  if (fromServer) return fromServer
  const status = e?.response?.status ?? e?.statusCode
  if (status) return `Sign in failed (server error ${status}). Please try again in a moment.`
  if (e?.name === 'FetchError' || /fetch|network|timeout|abort/i.test(String(e?.message))) {
    return 'Could not reach Viorp. Check your internet connection and try again.'
  }
  return `Sign in failed (${String(e?.message || 'unknown error').slice(0, 120)}). Please try again.`
}
