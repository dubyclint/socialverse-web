// ============================================================================
// FILE: /plugins/session-timeout.client.ts
// Locks the wallet after the idle window in the user's general settings (15 min
// to 8 h); the social app stays signed in, like Facebook/TikTok. Only a very long
// absence (30 days) signs the user out. The last-activity stamp is persisted so
// idle time keeps counting while the app or tab is closed.
// ============================================================================
import { defineNuxtPlugin, useRouter } from '#app'
import { watch } from 'vue'
import { useSupabaseUser, useSupabaseClient } from '#imports'

const ACTIVITY_KEY = 'socialverse:last-activity'
const MAX_IDLE_MINUTES = 8 * 60
const DEFAULT_IDLE_MINUTES = 30
const SIGN_OUT_AFTER_MS = 30 * 24 * 60 * 60 * 1000

export default defineNuxtPlugin({
  name: 'socialverse-session-timeout',

  setup() {
    if (!import.meta.client) return

    const user = useSupabaseUser()
    const router = useRouter()
    const { settings, load } = useUserSettings()

    const walletLock = useWalletLock()

    // Wallet lock is mandatory: 8 hours at most, shorter if the user picked it.
    const timeoutMs = () => {
      const minutes = Number(settings.value?.general?.idleLogoutMinutes) || DEFAULT_IDLE_MINUTES
      return Math.min(minutes, MAX_IDLE_MINUTES) * 60 * 1000
    }

    let inactivityTimer: ReturnType<typeof setTimeout> | null = null
    // Never judge idleness against the default before the user's own window has loaded.
    let settingsReady = false

    const readLastActivity = (): number => {
      const stored = Number(window.localStorage.getItem(ACTIVITY_KEY))
      return Number.isFinite(stored) && stored > 0 ? stored : Date.now()
    }

    const signOut = async () => {
      window.localStorage.removeItem(ACTIVITY_KEY)
      await useSupabaseClient().auth.signOut()
      await router.push('/signin')
      window.dispatchEvent(new CustomEvent('session-expired'))
    }

    const expire = () => {
      if (!walletLock.locked.value) walletLock.lock()
    }

    const clearInactivityTimer = () => {
      if (inactivityTimer) clearTimeout(inactivityTimer)
      inactivityTimer = null
    }

    /** Schedules against the persisted stamp so a reopened tab resumes the clock. */
    const scheduleFromStamp = () => {
      clearInactivityTimer()
      if (!user.value || !settingsReady || !timeoutMs()) return

      const idleFor = Date.now() - readLastActivity()
      if (idleFor >= SIGN_OUT_AFTER_MS) {
        void signOut()
        return
      }
      const remaining = timeoutMs() - idleFor
      if (remaining <= 0) {
        expire()
        return
      }
      inactivityTimer = setTimeout(expire, remaining)
    }

    const resetInactivityTimer = () => {
      if (!user.value) {
        clearInactivityTimer()
        return
      }
      // Until the stored stamp has been judged against the saved window, a first tap must not overwrite it.
      if (!settingsReady) return
      window.localStorage.setItem(ACTIVITY_KEY, String(Date.now()))
      scheduleFromStamp()
    }

    const events = ['mousedown', 'keydown', 'scroll', 'touchstart', 'click']
    const handleActivity = () => {
      if (user.value) resetInactivityTimer()
    }
    events.forEach(event => window.addEventListener(event, handleActivity, { passive: true }))

    // A tab that was hidden for hours must not be treated as active on return.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) scheduleFromStamp()
    })

    watch(
      () => user.value,
      (signedIn, wasSignedIn) => {
        if (!signedIn) {
          // Only a real sign-out clears the stamp; at cold start the session may still be restoring.
          if (wasSignedIn) window.localStorage.removeItem(ACTIVITY_KEY)
          clearInactivityTimer()
          return
        }
        // Resume an existing idle window rather than restarting it on reload.
        if (!window.localStorage.getItem(ACTIVITY_KEY)) {
          window.localStorage.setItem(ACTIVITY_KEY, String(Date.now()))
        }
        void load().catch(() => undefined).finally(() => {
          settingsReady = true
          scheduleFromStamp()
        })
      },
      { immediate: true }
    )

    return {
      provide: {
        sessionTimeout: {
          resetTimer: resetInactivityTimer,
          clearTimer: clearInactivityTimer
        }
      }
    }
  }
})
