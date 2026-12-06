<template>
  <div
    v-if="config?.maintenance"
    class="app-maint"
    role="status"
  >
    {{ config.maintenance_message || 'Viorp is under maintenance. Some features may be unavailable.' }}
  </div>
  <div
    v-if="mode"
    class="app-update"
    role="dialog"
    aria-modal="true"
    aria-labelledby="app-update-title"
  >
    <div class="app-update__card">
      <h2 id="app-update-title">
        {{ mode === 'force' ? 'Update required' : 'Update available' }}
      </h2>
      <p>{{ config?.update_message || (mode === 'force' ? 'This version of Viorp is no longer supported. Update to keep using the app.' : 'A newer version of Viorp is available.') }}</p>
      <div class="app-update__actions">
        <button
          v-if="mode === 'soft'"
          type="button"
          class="later"
          @click="dismiss"
        >
          Later
        </button>
        <button
          v-if="storeUrl"
          type="button"
          class="now"
          @click="openStore"
        >
          Update now
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Capacitor } from '@capacitor/core'
import { compareVersions } from '~/utils/semver'

interface RemoteConfig {
  min_version: string
  latest_version: string
  store_url_android: string
  store_url_ios: string
  update_message: string
  maintenance: boolean
  maintenance_message: string
  features: Record<string, boolean>
}

const config = useState<RemoteConfig | null>('remote-config', () => null)
const nativeVersion = ref('')
const dismissed = ref(false)
const platform = Capacitor.getPlatform()

const storeUrl = computed(() => platform === 'ios' ? config.value?.store_url_ios : config.value?.store_url_android)
const mode = computed<'force' | 'soft' | null>(() => {
  const c = config.value
  if (!c || !nativeVersion.value || !storeUrl.value) return null
  if (c.min_version && compareVersions(nativeVersion.value, c.min_version) < 0) return 'force'
  if (!dismissed.value && c.latest_version && compareVersions(nativeVersion.value, c.latest_version) < 0) return 'soft'
  return null
})

const dismiss = () => {
  dismissed.value = true
  try { localStorage.setItem('viorp.updateDismissed', config.value?.latest_version || '') } catch { /* storage unavailable */ }
}
const openStore = () => { if (storeUrl.value) window.open(storeUrl.value, '_system') }

onMounted(async () => {
  try {
    config.value = await $fetch<RemoteConfig>('/api/app/config', { retry: 1 })
  } catch {
    return
  }
  if (!Capacitor.isNativePlatform()) return
  try {
    const { App } = await import('@capacitor/app')
    nativeVersion.value = (await App.getInfo()).version
    dismissed.value = localStorage.getItem('viorp.updateDismissed') === config.value?.latest_version
  } catch { /* not available */ }
})
</script>

<style scoped>
.app-maint {
  position: fixed; left: 0; right: 0; bottom: 0; z-index: 9998;
  padding: 8px 12px calc(8px + env(safe-area-inset-bottom));
  background: #1d4ed8; color: #fff; font-size: .85rem; text-align: center;
}
.app-update {
  position: fixed; inset: 0; z-index: 10000; display: grid; place-items: center;
  background: rgba(0, 0, 0, .6); padding: 24px;
}
.app-update__card {
  width: min(360px, 100%); background: #0f172a; color: #f8fafc; border-radius: 16px; padding: 20px;
  box-shadow: 0 20px 40px rgba(0, 0, 0, .4);
}
.app-update__card h2 { margin: 0 0 8px; font-size: 1.1rem; }
.app-update__card p { margin: 0 0 16px; font-size: .9rem; color: #cbd5e1; }
.app-update__actions { display: flex; gap: 8px; justify-content: flex-end; }
.app-update__actions button { border: 0; border-radius: 10px; padding: 10px 14px; font-weight: 600; cursor: pointer; }
.later { background: transparent; color: #cbd5e1; }
.now { background: #2563eb; color: #fff; }
</style>
