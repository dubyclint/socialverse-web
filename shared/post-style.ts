/** Backgrounds for text-on-colour "quote" posts; the key is stored, the CSS is resolved on render. */
export const QUOTE_BACKGROUNDS: Record<string, string> = {
  violet: 'linear-gradient(135deg, #7c3aed, #db2777)',
  ocean: 'linear-gradient(135deg, #0ea5e9, #6366f1)',
  sunset: 'linear-gradient(135deg, #f59e0b, #ef4444)',
  forest: 'linear-gradient(135deg, #059669, #0d9488)',
  night: 'linear-gradient(135deg, #0f172a, #334155)',
  rose: 'linear-gradient(135deg, #fb7185, #f472b6)',
  gold: 'linear-gradient(135deg, #ca8a04, #a16207)',
  black: '#000000'
}
export const QUOTE_MAX_CHARS = 280
/** Posts this short (and without media) render bold and larger. */
export const SHORT_POST_CHARS = 150

export interface PostStyle { type: 'quote', bg: string }

export const parsePostStyle = (value: unknown): PostStyle | null => {
  const v = value as { type?: unknown, bg?: unknown } | null
  return v?.type === 'quote' && typeof v.bg === 'string' && v.bg in QUOTE_BACKGROUNDS ? { type: 'quote', bg: v.bg } : null
}
