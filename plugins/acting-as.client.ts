import { applyActingAs, setActingAs } from '~/utils/acting-as'
import { Capacitor } from '@capacitor/core'
import { useContextStore } from '~/stores/context'
import { useChatStore } from '~/stores/chat'
import { DEFAULT_USER_SETTINGS } from '~/shared/user-settings'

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
  // Bearer values this plugin added. A retry after a 401 carries the old header, so a
  // value we injected is replaced with the refreshed token; caller-set headers are kept.
  const injected = new Set<string>()
  const withBearer = async (headers: Headers) => {
    const current = headers.get('authorization')
    if (current && !injected.has(current)) return
    const { data } = await supabase.auth.getSession()
    if (!data.session?.access_token) return
    const value = `Bearer ${data.session.access_token}`
    injected.add(value)
    headers.set('authorization', value)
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
      const unlock = walletUnlockHeader()
      if (unlock && typeof request === 'string' && /\/api\/(wallet|p2p)\//.test(request)) {
        const headers = new Headers(options.headers as HeadersInit | undefined)
        headers.set('x-wallet-unlock', unlock)
        options.headers = headers
      }
      // Retries arrive with the already-absolute URL, so match both forms.
      const relative = typeof request === 'string' && request.startsWith('/api/')
      if (apiBase && (relative || (typeof request === 'string' && request.startsWith(`${apiBase}/api/`)))) {
        if (relative) options.baseURL = apiBase
        // Password sign-in needs no token; reading a stale stored session here must not block or break it.
        if (/\/api\/auth\/login$/.test(String(request))) return
        const headers = new Headers(options.headers as HeadersInit | undefined)
        await withBearer(headers)
        options.headers = headers
      }
    },
    async onResponseError({ response }) {
      if (response.status === 401 && useSupabaseUser().value) await refreshOnce()
      // Money endpoint refused an idle session: ask for the password, then the user retries.
      // Other 423s (e.g. a frozen balance) are not about the password, so only the wallet-lock error prompts.
      const body = response._data as { statusMessage?: string, message?: string } | undefined
      if (response.status === 423 && /wallet locked/i.test(String(body?.statusMessage ?? body?.message ?? response.statusText ?? ''))) {
        const lock = useWalletLock()
        lock.lock()
        lock.prompt.value = true
      }
    }
  }) as typeof globalThis.$fetch

  // A revoked/expired refresh token signs the client out; send the user to sign in
  // instead of leaving a signed-in shell whose every request fails with 401.
  const router = useRouter()
  supabase.auth.onAuthStateChange((event) => {
    if (event !== 'SIGNED_OUT') return
    const route = router.currentRoute.value
    if (['/', '/signin', '/signup'].includes(route.path) || route.path.startsWith('/auth/')) return
    router.replace(`/signin?redirect=${encodeURIComponent(route.fullPath)}`).catch(() => undefined)
  })

  const supabaseUser = useSupabaseUser()
  const context = useContextStore()
  const chatStore = useChatStore()
  const userSettings = useUserSettings()
  watch(() => supabaseUser.value?.id, (id, previous) => {
    // Another account (or none): drop the previous account's chats and settings.
    if (previous && previous !== id) chatStore.reset()
    // Make every load() (e.g. the idle timer's) wait for this account's saved settings.
    userSettings.loaded.value = false
    if (id) {
      context.init().catch(e => console.error('[context] init failed', e))
      void userSettings.load(true)
    } else {
      context.reset()
      userSettings.settings.value = { ...DEFAULT_USER_SETTINGS }
    }
  }, { immediate: true })
})
