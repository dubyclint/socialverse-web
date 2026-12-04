import { applyActingAs, setActingAs } from '~/utils/acting-as'
import { Capacitor } from '@capacitor/core'
import { useContextStore } from '~/stores/context'

const RETRY_STATUS = [401, 408, 409, 425, 429, 500, 502, 503, 504]

// Every $fetch carries the active identity so the server can authorise Page actions.
// A 401 while a local session exists usually means the access-token cookie expired
// (app backgrounded, weak network); refresh it once and retry instead of failing.
export default defineNuxtPlugin(() => {
  const supabase = useSupabaseClient()
  let refreshing: Promise<boolean> | null = null
  const refreshOnce = () => {
    // getSession refreshes an expired token under the client's own lock; a manual
    // refreshSession() here raced the auto-refresh, reused the rotated refresh token
    // and made Supabase revoke the session (the "logged out on bad network" bug).
    refreshing ??= supabase.auth.getSession()
      .then(({ data, error }) => !error && !!data.session)
      .catch(() => false)
      .finally(() => { setTimeout(() => { refreshing = null }, 5_000) })
    return refreshing
  }

  try {
    const saved = localStorage.getItem('viorp.activeActor')
    if (saved) setActingAs({ id: saved, type: 'PAGE' })
  } catch { /* storage unavailable */ }

  // Native shells serve the bundled SPA from a local origin (capacitor://localhost,
  // https://localhost), so relative /api calls are sent to the deployed backend with
  // the Supabase access token as a Bearer (cookies are not shared cross-origin).
  const apiBase = Capacitor.isNativePlatform()
    ? String(useRuntimeConfig().public.apiUrl || useRuntimeConfig().public.siteUrl || '').replace(/\/$/, '')
    : ''
  const toApi = (url: string) => (apiBase && url.startsWith('/api/') ? apiBase + url : url)
  const withBearer = async (headers: Headers) => {
    if (headers.has('authorization')) return
    const { data } = await supabase.auth.getSession()
    if (data.session?.access_token) headers.set('authorization', `Bearer ${data.session.access_token}`)
  }
  if (apiBase) {
    const nativeFetch = window.fetch.bind(window)
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      if (typeof input === 'string' && input.startsWith('/api/')) {
        const headers = new Headers(init?.headers)
        await withBearer(headers)
        return nativeFetch(toApi(input), { ...init, headers })
      }
      return nativeFetch(input, init)
    }
  }

  const base = globalThis.$fetch
  globalThis.$fetch = base.create({
    retryStatusCodes: RETRY_STATUS,
    retryDelay: ctx => (ctx.response?.status === 401 ? 400 : 0),
    async onRequest({ request, options }) {
      applyActingAs(options as { headers?: HeadersInit })
      if (apiBase && typeof request === 'string' && request.startsWith('/api/')) {
        options.baseURL = apiBase
        const headers = new Headers(options.headers as HeadersInit | undefined)
        await withBearer(headers)
        options.headers = headers
      }
    },
    async onResponseError({ response }) {
      if (response.status === 401 && useSupabaseUser().value) await refreshOnce()
    }
  }) as typeof globalThis.$fetch

  const supabaseUser = useSupabaseUser()
  const context = useContextStore()
  watch(() => supabaseUser.value?.id, (id) => {
    if (id) context.init().catch(e => console.error('[context] init failed', e))
    else context.reset()
  }, { immediate: true })
})
