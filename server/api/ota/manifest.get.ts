import { getQuery, setHeader } from 'h3'
import { getMobileAppConfig } from '~/server/utils/mobile-app-config'
import { compareVersions } from '~/utils/semver'

/**
 * Self-hosted OTA fallback used when Capgo Cloud is unavailable. CI publishes every OTA
 * bundle as a GitHub release asset (tag ota-<channel>-v<version>, see _deploy.yml); GitHub
 * serves the zip for free, and this endpoint only points apps at the newest one.
 */
interface Release { tag_name: string, draft: boolean, body: string | null, assets: { name: string, browser_download_url: string }[] }

const REPO = process.env.OTA_GITHUB_REPO || 'dubyclint/socialverse-web'
const CHANNELS = new Set(['production', 'development'])
const cache = new Map<string, { at: number, value: { version: string | null, zipUrl: string, checksum: string } }>()

const latestFromGithub = async (channel: string) => {
  const hit = cache.get(channel)
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.value
  const headers: Record<string, string> = { accept: 'application/vnd.github+json', 'user-agent': 'viorp-ota' }
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  let value = hit?.value ?? { version: null, zipUrl: '', checksum: '' }
  try {
    const releases = await $fetch<Release[]>(`https://api.github.com/repos/${REPO}/releases?per_page=50`, { headers, timeout: 8000 })
    const prefix = `ota-${channel}-v`
    let best: { version: string, zipUrl: string, checksum: string } | null = null
    for (const r of releases) {
      if (r.draft || !r.tag_name.startsWith(prefix)) continue
      const asset = r.assets.find(a => a.name.endsWith('.zip'))
      const version = r.tag_name.slice(prefix.length)
      // The native updater refuses bundles without the zip's SHA-256 (CI writes it into the release notes).
      const checksum = /sha256:\s*([a-f0-9]{64})/i.exec(r.body || '')?.[1]?.toLowerCase() || ''
      if (asset && checksum && (!best || compareVersions(version, best.version) > 0)) best = { version, zipUrl: asset.browser_download_url, checksum }
    }
    if (best) value = best
  } catch (err) {
    console.warn('[ota] GitHub release lookup failed; serving last known manifest', (err as Error).message)
  }
  cache.set(channel, { at: Date.now(), value })
  return value
}

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'public, max-age=300, s-maxage=300')
  const channel = String(getQuery(event).channel || 'production')
  if (!CHANNELS.has(channel)) return { version: null, zipUrl: '', checksum: '' }
  const config = await getMobileAppConfig()
  if (!config.ota_fallback) return { version: null, zipUrl: '', checksum: '' }
  return await latestFromGithub(channel)
})
