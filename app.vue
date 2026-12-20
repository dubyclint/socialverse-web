<template>
  <div id="app" class="app-container">
    <DotVLoader v-if="isHydrating" fullscreen :size="112" label="Viorp" />

    <div v-else class="app-content">
      <NuxtPage :page-key="r => `${r.fullPath}#${pageKey}`" />
    </div>

    <ClientOnly>
      <Sonner />
      <CallHost v-if="supabaseUser" />
      <WalletLockModal v-if="supabaseUser" />
      <CelebrateLayer />
      <GiftRain v-if="supabaseUser" />
      <OfflineBanner />
      <PullToRefresh />
      <AppUpdatePrompt />
      <GlobalAnnouncement v-if="route.path !== '/feed'" />
    </ClientOnly>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useSupabaseUser, useRoute } from '#imports'
import { useUserStore } from '~/stores/user'
import { usePresence } from '~/composables/usePresence'
import { useDiscoveryStore } from '~/stores/useDiscovery'
import CallHost from '~/components/chat/call-host.vue'
import CelebrateLayer from '~/components/celebrate-layer.vue'
import GiftRain from '~/components/gift-rain.vue'
import OfflineBanner from '~/components/offline-banner.vue'
import AppUpdatePrompt from '~/components/app-update-prompt.vue'
import GlobalAnnouncement from '~/components/global-announcement.vue'
import PullToRefresh from '~/components/pull-to-refresh.vue'
import { useAppRefresh } from '~/composables/use-app-refresh'

const isHydrating = ref(true)
const route = useRoute()
const supabaseUser = useSupabaseUser()
const userStore = useUserStore()
const discoveryStore = useDiscoveryStore()
const { pageKey } = useAppRefresh()

// Initialize heartbeat
usePresence()

onMounted(async () => {
  const revealApp = () => {
    isHydrating.value = false
  }

  // Listen before any awaiting so the plugin's event can't be missed
  if (window.__appPluginReady) {
    revealApp()
  } else {
    window.addEventListener('app:plugin-ready', revealApp, { once: true })
  }

  // Pre-fetch session and discovery feed concurrently so the feed is ready as
  // soon as the app loads. Neither may keep the loader on screen if it fails.
  await Promise.allSettled([
    userStore.initializeSession(),
    // The discovery feed requires an authenticated session
    supabaseUser.value ? discoveryStore.warmupFeed() : Promise.resolve()
  ])

  revealApp()
})
</script>
