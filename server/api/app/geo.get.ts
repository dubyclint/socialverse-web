import { getRequestHeader, setHeader } from 'h3'

/** Visitor's country from Cloudflare's edge (no lookup, no IP stored); used to pick a first-visit language. */
export default defineEventHandler((event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  const country = String(getRequestHeader(event, 'cf-ipcountry') || '').toUpperCase()
  return { country: /^[A-Z]{2}$/.test(country) && country !== 'XX' && country !== 'T1' ? country : null }
})
