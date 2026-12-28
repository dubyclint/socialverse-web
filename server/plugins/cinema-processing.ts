import { resumeCinemaProcessing } from '~/server/utils/cinema-process'

/** Picks up uploads whose HLS renditions, fingerprint or sound clip are not built yet (also after a restart). */
export default defineNitroPlugin(() => {
  if (import.meta.prerender || process.env.NITRO_PRERENDER === 'true') return
  const run = () => { void resumeCinemaProcessing().catch(() => undefined) }
  setTimeout(run, 90_000)
  setInterval(run, 15 * 60_000).unref?.()
})
