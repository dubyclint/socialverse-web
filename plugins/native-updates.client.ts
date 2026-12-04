import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import { CapacitorUpdater } from '@capgo/capacitor-updater'

const pendingKey = 'viorp:pending-native-bundle'

export default defineNuxtPlugin((app) => {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('CapacitorUpdater')) return

  const pending = Preferences.get({ key: pendingKey })
  void CapacitorUpdater.addListener('updateAvailable', ({ bundle }) => {
    void Preferences.set({ key: pendingKey, value: bundle.id }).catch(console.warn)
  }).catch(console.warn)

  app.hook('app:mounted', async () => {
    try {
      await CapacitorUpdater.notifyAppReady()
      const { value } = await pending
      if (!value) return
      await Preferences.remove({ key: pendingKey })
      const { bundle } = await CapacitorUpdater.current()
      if (bundle.id !== value) await CapacitorUpdater.set({ id: value })
    } catch (error) {
      console.warn('[native updates] Kept the current bundle', error)
    }
  })
})
