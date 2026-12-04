import { afterEach, describe, expect, it, vi } from 'vitest'
import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import { CapacitorUpdater } from '@capgo/capacitor-updater'
import type { UpdateAvailableEvent } from '@capgo/capacitor-updater'

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: vi.fn(), isPluginAvailable: vi.fn() },
}))
vi.mock('@capacitor/preferences', () => ({
  Preferences: { get: vi.fn(), set: vi.fn(), remove: vi.fn() },
}))
vi.mock('@capgo/capacitor-updater', () => ({
  CapacitorUpdater: { addListener: vi.fn(), current: vi.fn(), set: vi.fn(), notifyAppReady: vi.fn() },
}))

describe('native OTA lifecycle', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetAllMocks()
    vi.resetModules()
  })

  it('defers a downloaded bundle to the next startup and reports readiness after mount', async () => {
    type Hook = () => void | Promise<void>
    const hooks = new Map<string, Hook>()
    const hook = (name: string, callback: Hook) => hooks.set(name, callback)
    vi.stubGlobal('defineNuxtPlugin', (setup: (app: { hook: typeof hook }) => void) => setup)
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true)
    vi.mocked(Capacitor.isPluginAvailable).mockReturnValue(true)
    vi.mocked(Preferences.get).mockResolvedValueOnce({ value: null }).mockResolvedValueOnce({ value: 'downloaded' })
    vi.mocked(Preferences.set).mockResolvedValue(undefined)
    vi.mocked(CapacitorUpdater.addListener).mockResolvedValue({ remove: async () => {} })
    const downloaded = { id: 'downloaded', version: '1.2.3', downloaded: '', status: 'pending' as const, checksum: '' }
    vi.mocked(CapacitorUpdater.current).mockResolvedValue({
      bundle: { ...downloaded, id: 'builtin', status: 'success' },
      native: '1.0.0',
    })
    vi.mocked(CapacitorUpdater.notifyAppReady).mockResolvedValue({ bundle: downloaded })
    const { default: setup } = await import('~/plugins/native-updates.client')
    setup({ hook } as unknown as Parameters<typeof setup>[0])
    await hooks.get('app:beforeMount')?.()
    expect(CapacitorUpdater.notifyAppReady).not.toHaveBeenCalled()
    await hooks.get('app:mounted')?.()
    expect(CapacitorUpdater.notifyAppReady).toHaveBeenCalledOnce()

    const onUpdate = vi.mocked(CapacitorUpdater.addListener).mock.calls[0]![1] as unknown as (event: UpdateAvailableEvent) => void
    onUpdate({ bundle: downloaded })
    expect(Preferences.set).toHaveBeenCalledWith({ key: 'viorp:pending-native-bundle', value: 'downloaded' })
    expect(CapacitorUpdater.set).not.toHaveBeenCalled()

    setup({ hook } as unknown as Parameters<typeof setup>[0])
    await hooks.get('app:beforeMount')?.()
    expect(Preferences.remove).toHaveBeenCalledWith({ key: 'viorp:pending-native-bundle' })
    expect(CapacitorUpdater.set).toHaveBeenCalledExactlyOnceWith({ id: 'downloaded' })
    expect(CapacitorUpdater.notifyAppReady).toHaveBeenCalledOnce()
  })
})
