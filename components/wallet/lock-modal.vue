<template>
  <div v-if="open" class="wl-backdrop" role="dialog" aria-modal="true" aria-labelledby="wl-title">
    <form class="wl-card" @submit.prevent="submit">
      <div class="wl-icon">🔒</div>
      <h2 id="wl-title" class="wl-title">{{ $t('ui.wallet_locked_247d', 'Wallet locked') }}</h2>
      <p class="wl-text">{{ $t('ui.for_your_security_enter_your_pas_28c0', 'For your security, enter your password to open your wallet, withdraw or trade P2P.') }}</p>
      <input v-model="password" type="password" autocomplete="current-password" class="wl-input" :placeholder="$t('ui.password_8be3', 'Password')" required>
      <p v-if="error" class="wl-error">{{ error }}</p>
      <button type="submit" class="wl-btn" :disabled="busy || !password">{{ busy ? 'Checking…' : 'Unlock' }}</button>
      <button type="button" class="wl-link" @click="leave">{{ $t('ui.not_now_e457', 'Not now') }}</button>
    </form>
  </div>
</template>

<script setup lang="ts">
const route = useRoute()
const { locked, prompt, unlock } = useWalletLock()
const password = ref('')
const busy = ref(false)
const error = ref('')

const moneyRoute = computed(() => route.path.startsWith('/wallet') || route.path.startsWith('/p2p'))
const open = computed(() => prompt.value || (locked.value && moneyRoute.value))

const submit = async () => {
  busy.value = true; error.value = ''
  try {
    await unlock(password.value)
    password.value = ''
  } catch (e) {
    error.value = (e as { data?: { statusMessage?: string } })?.data?.statusMessage || 'Could not unlock. Try again.'
  } finally { busy.value = false }
}

const leave = () => {
  prompt.value = false
  password.value = ''; error.value = ''
  if (moneyRoute.value && locked.value) void navigateTo('/feed', { replace: true })
}
</script>

<style scoped>
.wl-backdrop { position: fixed; inset: 0; z-index: 9998; display: flex; align-items: center; justify-content: center; padding: 1rem; background: rgba(2, 6, 23, .72); backdrop-filter: blur(10px); }
.wl-card { width: 100%; max-width: 22rem; background: #0f172a; border: 1px solid #1e293b; border-radius: 1rem; padding: 1.5rem; display: flex; flex-direction: column; gap: .75rem; text-align: center; color: #f1f5f9; }
.wl-icon { font-size: 2rem; }
.wl-title { font-size: 1.1rem; font-weight: 800; }
.wl-text { font-size: .8rem; color: #94a3b8; }
.wl-input { width: 100%; padding: .75rem; border-radius: .75rem; background: #020617; border: 1px solid #334155; color: #f1f5f9; font-size: .9rem; }
.wl-error { font-size: .75rem; color: #f87171; }
.wl-btn { padding: .75rem; border-radius: .75rem; background: #4f46e5; color: #fff; font-weight: 700; font-size: .85rem; }
.wl-btn:disabled { opacity: .5; }
.wl-link { font-size: .75rem; color: #94a3b8; }
</style>
