const VIDEO = /\.(mp4|webm|mov|m4v|3gp|mkv)(\?|#|$)/i

/** Uploaded videos get a still frame stored next to them as `<video>.poster.jpg` (see use-file-upload). */
export const posterOf = (url: string | null | undefined): string | null =>
  url && VIDEO.test(url) && !/\.m3u8/i.test(url) ? `${url.split(/[?#]/)[0]}.poster.jpg` : null

/** Smaller copy of a photo served through the /media proxy (resized there when image transforms are on; otherwise the original). */
export const thumbOf = (url: string | null | undefined, width: number): string | null => {
  if (!url) return null
  if (!/\/media\/[^?#]+\.(jpe?g|png|webp)$/i.test(url.split(/[?#]/)[0]!)) return url
  return `${url.split(/[?#]/)[0]}?w=${Math.round(width)}`
}
