const VIDEO = /\.(mp4|webm|mov|m4v|3gp|mkv)(\?|#|$)/i

/** Uploaded videos get a still frame stored next to them as `<video>.poster.jpg` (see use-file-upload). */
export const posterOf = (url: string | null | undefined): string | null =>
  url && VIDEO.test(url) && !/\.m3u8/i.test(url) ? `${url.split(/[?#]/)[0]}.poster.jpg` : null
