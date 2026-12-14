<!-- Money rain once per received gift, on whatever screen the user is on, plus a short "who sent it" banner. -->
<template>
  <Transition name="gift-banner">
    <NuxtLink v-if="banner" to="/wallet" class="gift-banner" @click="banner = ''">
      <span aria-hidden="true">🎁</span> {{ banner }}
    </NuxtLink>
  </Transition>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { useSupabaseClient, useSupabaseUser } from '#imports'

interface GiftNote { id: string, message_text: string | null, notifier: { display_name?: string | null, username?: string | null } | null }

const SEEN_KEY = 'viorp.giftRain'
const supabase = useSupabaseClient()
const user = useSupabaseUser()
const { cashRain } = useCelebrate()
const banner = ref('')
let channel: RealtimeChannel | null = null
let hideTimer: ReturnType<typeof setTimeout> | null = null

const readSeen = (): string[] => {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '[]') as string[] } catch { return [] }
}
/** Returns only ids not celebrated yet on this device and remembers them. */
const claim = (ids: string[]): string[] => {
  const seen = readSeen()
  const fresh = ids.filter(id => !seen.includes(id))
  if (fresh.length) {
    try { localStorage.setItem(SEEN_KEY, JSON.stringify([...fresh, ...seen].slice(0, 200))) } catch { /* storage full */ }
  }
  return fresh
}

const show = (text: string) => {
  cashRain()
  banner.value = text
  if (hideTimer) clearTimeout(hideTimer)
  hideTimer = setTimeout(() => { banner.value = '' }, 4500)
}
const nameOf = (n?: GiftNote | null) => n?.notifier?.display_name || n?.notifier?.username || 'Someone'

const unreadGifts = async (limit: number): Promise<GiftNote[]> =>
  (await $fetch<{ data: GiftNote[] }>('/api/user/notifications', { query: { limit, type: 'GIFT_RECEIVED', unread: '1' } }).catch(() => ({ data: [] }))).data ?? []

onMounted(async () => {
  const uid = (user.value as { id?: string, sub?: string } | null)?.id ?? (user.value as { sub?: string } | null)?.sub
  if (!uid) return

  // Gifts that arrived while the app was closed: one rain for the batch.
  const missed = await unreadGifts(20)
  const fresh = claim(missed.map(n => n.id))
  if (fresh.length === 1) show(`${nameOf(missed.find(n => n.id === fresh[0]))} sent you a gift`)
  else if (fresh.length > 1) show(`You received ${fresh.length} gifts`)

  channel = supabase
    .channel(`gift-rain:${uid}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${uid}` }, async (payload) => {
      const row = payload.new as { id?: string, event_type?: string }
      if (row.event_type !== 'GIFT_RECEIVED' || !row.id || !claim([row.id]).length) return
      const latest = (await unreadGifts(5)).find(n => n.id === row.id)
      show(`${nameOf(latest)} sent you a gift`)
    })
    .subscribe()
})

onBeforeUnmount(() => {
  if (channel) void supabase.removeChannel(channel)
  if (hideTimer) clearTimeout(hideTimer)
})
</script>

<style scoped>
.gift-banner {
  position: fixed;
  top: calc(env(safe-area-inset-top, 0px) + 12px);
  left: 50%;
  z-index: 10001;
  transform: translateX(-50%);
  max-width: calc(100vw - 24px);
  padding: 10px 16px;
  font-size: 14px;
  font-weight: 700;
  color: #fff;
  text-decoration: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  background: linear-gradient(135deg, #f59e0b, #db2777);
  border-radius: 999px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.4);
}
.gift-banner-enter-active, .gift-banner-leave-active { transition: opacity 0.25s, transform 0.25s; }
.gift-banner-enter-from, .gift-banner-leave-to { opacity: 0; transform: translate(-50%, -12px); }
</style>
