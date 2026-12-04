import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import { CapacitorUpdater } from '@capgo/capacitor-updater'

const pendingKey = 'viorp:pending-native-bundle'

export default defineNuxtPlugin((app) => {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('CapacitorUpdater')) return

  const pending = Preferences.get({ key: pendingKey }).then(({ value }) => value).catch((error) => {
    console.warn('[native updates] Could not read the pending bundle', error)
    return null
  })
  void CapacitorUpdater.addListener('updateAvailable', ({ bundle }) => {
    void Preferences.set({ key: pendingKey, value: bundle.id }).catch(console.warn)
  }).catch(console.warn)

  app.hook('app:beforeMount', async () => {
    try {
      const value = await pending
      if (!value) return
      await Preferences.remove({ key: pendingKey })
      const { bundle } = await CapacitorUpdater.current()
      if (bundle.id !== value) await CapacitorUpdater.set({ id: value })
    } catch (error) {
      console.warn('[native updates] Kept the current bundle', error)
    }
  })

  app.hook('app:mounted', async () => {
    await CapacitorUpdater.notifyAppReady().catch(console.warn)
  })
})
