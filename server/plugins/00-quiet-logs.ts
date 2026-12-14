/**
 * Production keeps warnings and errors only; set DEBUG_LOGS=1 to restore info logs while debugging.
 * The many per-request console.log calls otherwise flood log ingestion.
 */
export default defineNitroPlugin(() => {
  if (process.env.NODE_ENV !== 'production' || process.env.DEBUG_LOGS === '1') return
  const noop = () => {}
  console.log = noop
  console.info = noop
  console.debug = noop
})
