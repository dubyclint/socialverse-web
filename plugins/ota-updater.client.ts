import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { compareVersions } from '~/utils/semver'

/**
 * Hybrid OTA: Capgo Cloud first, self-hosted fallback second (autoUpdate is off in capacitor.config.ts).
 * - Capgo errors (trial ended, quota, paused, offline) are swallowed and the app asks
 *   /api/ota/manifest for the newest bundle CI published to GitHub releases instead.
 * - When the Capgo subscription is active again, the primary path succeeds again with no app update.
 * - Downloads apply on the next background/restart so nobody gets reloaded mid-action.
 */
const CHECK_INTERVAL_MS = 15 * 60_000

export default defineNuxtPlugin(() => {
  if (!Capacitor.isNativePlatform()) return
  const config = useRuntimeConfig()
  const channel = String(config.public.otaChannel || 'production')
  let running = false
  let lastCheck = 0
  let pendingId: string | null = null

  // A Capacitor plugin proxy answers every property, including `then`, so it must never be the
  // value a promise resolves to: that rejects with "CapacitorUpdater.then() is not implemented".
  let updaterRef: { current: typeof import('@capgo/capacitor-updater').CapacitorUpdater } | null = null
  const loadRef = async () => {
    if (!updaterRef) updaterRef = { current: (await import('@capgo/capacitor-updater')).CapacitorUpdater }
    return updaterRef
  }

  const stage = async (url: string, version: string, checksum: string) => {
    const updater = (await loadRef()).current
    const { bundle: current } = await updater.current()
    if (current.version === version) return true
    const { bundles } = await updater.list().catch(() => ({ bundles: [] as { id: string, version: string, status: string }[] }))
    const existing = bundles.find(b => b.version === version && b.status !== 'error')
    const bundle = existing ?? await updater.download({ url, version, checksum })
    await updater.next({ id: bundle.id })
    pendingId = bundle.id
    return true
  }

  const isNewer = async (version: string) => {
    const { bundle, native } = await (await loadRef()).current.current()
    const running = bundle.id === 'builtin' || !bundle.version || bundle.version === 'builtin' ? native : bundle.version
    return compareVersions(version, running) > 0 && compareVersions(version, native) >= 0
  }

  const check = async () => {
    if (running || Date.now() - lastCheck < CHECK_INTERVAL_MS) return
    running = true
    lastCheck = Date.now()
    try {
      const updater = (await loadRef()).current
      try {
        const latest = await updater.getLatest({ channel })
        if (latest?.url && latest.version && latest.checksum && !latest.error && await isNewer(latest.version)) {
          await stage(latest.url, latest.version, latest.checksum)
          return
        }
      } catch {
        console.info('[OTA] Capgo unavailable; checking self-hosted fallback')
      }
      try {
        const manifest = await $fetch<{ version: string | null, zipUrl: string, checksum?: string }>('/api/ota/manifest', { query: { channel }, retry: 0, timeout: 10_000 })
        if (manifest?.version && manifest.zipUrl && manifest.checksum && await isNewer(manifest.version)) {
          await stage(manifest.zipUrl, manifest.version, manifest.checksum)
        }
      } catch {
        // Offline or no update: keep running the bundled/current assets.
      }
    } finally {
      running = false
    }
  }

  void loadRef().then(ref => ref.current.notifyAppReady()).catch(() => {})
  void check()
  App.addListener('appStateChange', ({ isActive }) => {
    if (isActive) { void check(); return }
    // Swap to the downloaded bundle while the app is out of sight.
    if (pendingId) {
      const id = pendingId
      pendingId = null
      void loadRef().then(ref => ref.current.set({ id })).catch(() => {})
    }
  })
})
