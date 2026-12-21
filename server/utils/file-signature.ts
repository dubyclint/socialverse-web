/**
 * Checks a file's first bytes against its declared type, so a renamed executable or HTML page can't be
 * stored as an "image". Formats we can't fingerprint (plain text, CSV, some audio) pass by category.
 */
const has = (b: Uint8Array, at: number, sig: number[]) => sig.every((v, i) => b[at + i] === v)
const ascii = (b: Uint8Array, at: number, s: string) => has(b, at, [...s].map(c => c.charCodeAt(0)))

export const sniffType = (b: Uint8Array): string | null => {
  if (has(b, 0, [0xFF, 0xD8, 0xFF])) return 'image/jpeg'
  if (has(b, 0, [0x89, 0x50, 0x4E, 0x47])) return 'image/png'
  if (ascii(b, 0, 'GIF8')) return 'image/gif'
  if (ascii(b, 0, 'RIFF') && ascii(b, 8, 'WEBP')) return 'image/webp'
  if (ascii(b, 0, 'RIFF') && ascii(b, 8, 'WAVE')) return 'audio/wav'
  if (ascii(b, 0, 'RIFF') && ascii(b, 8, 'AVI ')) return 'video/avi'
  if (ascii(b, 4, 'ftyp')) {
    const brand = String.fromCharCode(...b.slice(8, 12))
    if (/^(heic|heix|hevc|heim|heis|mif1|msf1)/.test(brand)) return 'image/heic'
    if (/^avi[fs]/.test(brand)) return 'image/avif'
    if (/^(M4A |M4B )/.test(brand)) return 'audio/mp4'
    if (/^qt {2}/.test(brand)) return 'video/quicktime'
    if (/^3g/.test(brand)) return 'video/3gpp'
    return 'video/mp4'
  }
  if (has(b, 0, [0x1A, 0x45, 0xDF, 0xA3])) return 'video/webm'
  if (ascii(b, 0, 'OggS')) return 'audio/ogg'
  if (ascii(b, 0, 'ID3') || (b[0] === 0xFF && ((b[1] ?? 0) & 0xE0) === 0xE0)) return 'audio/mpeg'
  if (ascii(b, 0, '%PDF')) return 'application/pdf'
  if (has(b, 0, [0x50, 0x4B, 0x03, 0x04])) return 'application/zip'
  if (ascii(b, 0, 'MZ') || has(b, 0, [0x7F, 0x45, 0x4C, 0x46])) return 'application/x-executable'
  const head = new TextDecoder().decode(b.slice(0, 64)).trimStart().toLowerCase()
  if (head.startsWith('<!doctype html') || head.startsWith('<html') || head.startsWith('<script') || head.startsWith('<svg') || head.startsWith('<?xml')) return 'text/markup'
  return null
}

/** True when the bytes are consistent with the declared MIME type's family. */
export const signatureMatches = (bytes: Uint8Array, declared: string): boolean => {
  const actual = sniffType(bytes)
  const want = declared.toLowerCase()
  if (actual === 'application/x-executable' || actual === 'text/markup') return false
  if (want.startsWith('image/')) return Boolean(actual?.startsWith('image/'))
  if (want.startsWith('video/')) return Boolean(actual && (actual.startsWith('video/') || actual === 'audio/mp4'))
  if (want.startsWith('audio/')) return !actual || actual.startsWith('audio/') || actual.startsWith('video/')
  if (want === 'application/pdf') return actual === 'application/pdf'
  // Office files are zip containers.
  if (/officedocument|application\/zip/.test(want)) return actual === 'application/zip'
  return true
}
