// End-to-end encrypted chat files: AES-256-GCM on this device before upload; the key and IV travel only
// inside the Megolm-encrypted message, so storage and the server hold ciphertext.

export interface E2eeFile {
  url: string
  key: string
  iv: string
  mime: string
  name: string
  kind: 'image' | 'video' | 'audio' | 'file'
}

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))

export const sealFile = async (blob: Blob) => {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, await blob.arrayBuffer())
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', key))
  return { blob: new Blob([ciphertext], { type: 'application/octet-stream' }), key: b64(raw), iv: b64(iv) }
}

const opened = new Map<string, Promise<string>>()
const MAX_OPEN = 40
/** Keeps the most recently used decrypted files; older object URLs are released. */
const remember = (url: string, p: Promise<string>) => {
  opened.delete(url)
  opened.set(url, p)
  while (opened.size > MAX_OPEN) {
    const [oldest, old] = opened.entries().next().value!
    opened.delete(oldest)
    void old.then(u => URL.revokeObjectURL(u)).catch(() => {})
  }
}

/** The sender already has the plain file: show it without downloading. */
export const rememberFile = (url: string, blob: Blob) => {
  remember(url, Promise.resolve(URL.createObjectURL(blob)))
}

/** Downloads, decrypts and returns a local object URL for the file (cached per URL). */
export const openFile = (f: E2eeFile): Promise<string> => {
  let p = opened.get(f.url)
  if (!p) {
    p = (async () => {
      const res = await fetch(f.url)
      if (!res.ok) throw new Error(`download ${res.status}`)
      const key = await crypto.subtle.importKey('raw', unb64(f.key) as BufferSource, 'AES-GCM', false, ['decrypt'])
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv) as BufferSource }, key, await res.arrayBuffer())
      return URL.createObjectURL(new Blob([plain], { type: f.mime || 'application/octet-stream' }))
    })()
    remember(f.url, p)
    p.catch(() => opened.delete(f.url))
  } else {
    remember(f.url, p)
  }
  return p
}

export const isE2eeFileList = (v: unknown): v is E2eeFile[] =>
  Array.isArray(v) && v.length <= 10 && v.every(f => f && typeof f.url === 'string' && /^https:\/\//.test(f.url)
    && typeof f.key === 'string' && typeof f.iv === 'string' && typeof f.mime === 'string'
    && ['image', 'video', 'audio', 'file'].includes(f.kind))
