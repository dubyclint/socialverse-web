// Wallet lock: an idle session stays signed in for the social app, but wallet
// money actions need the password again (server answers 423 until unlocked).
const TOKEN_KEY = 'viorp.walletUnlock'
const LOCK_KEY = 'viorp.walletLocked'

const read = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
const write = (key: string, value: string | null) => {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value) } catch { /* storage unavailable */ }
}

/** Header value for money endpoints, when an unexpired unlock token exists. */
export const walletUnlockHeader = (): string | null => {
  const raw = read(TOKEN_KEY)
  if (!raw) return null
  const [token, exp] = raw.split('|')
  return token && Number(exp) > Date.now() ? token : null
}

export const useWalletLock = () => {
  const locked = useState('wallet-locked', () => import.meta.client && read(LOCK_KEY) === '1')
  const prompt = useState('wallet-lock-prompt', () => false)

  const lock = () => {
    write(TOKEN_KEY, null)
    write(LOCK_KEY, '1')
    locked.value = true
  }
  /** A fresh password sign-in already proves the user, so nothing stays locked. */
  const clear = () => {
    write(LOCK_KEY, null)
    locked.value = false
    prompt.value = false
  }
  const unlock = async (password: string) => {
    const res = await $fetch<{ token: string, expiresAt: number }>('/api/wallet/unlock', { method: 'POST', body: { password } })
    write(TOKEN_KEY, `${res.token}|${res.expiresAt}`)
    clear()
  }
  return { locked, prompt, lock, clear, unlock }
}
