import { createApp, toWebHandler } from 'h3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import cors from '~/server/middleware/00-00-cors'

const handle = toWebHandler(createApp()
  .use(cors)
  .use(() => ({ ok: true })))

const preflight = (origin: string) => handle(new Request('https://viorp.com/api/status', {
  method: 'OPTIONS',
  headers: {
    Origin: origin,
    'Access-Control-Request-Method': 'POST',
    'Access-Control-Request-Headers': 'authorization,x-acting-as-actor-type',
  },
}))

afterEach(() => vi.unstubAllEnvs())

describe('API CORS', () => {
  it.each(['capacitor://localhost', 'http://localhost', 'https://viorp.com'])(
    'answers %s preflights without reaching the route',
    async (origin) => {
      const response = await preflight(origin)
      expect(response.status).toBe(204)
      expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin)
      expect(response.headers.get('Access-Control-Allow-Credentials')).toBe('true')
      expect(response.headers.get('Access-Control-Allow-Headers')).toContain('Authorization')
      expect(response.headers.get('Vary')).toBe('Origin')
    },
  )

  it('allows the configured runtime site on normal requests', async () => {
    vi.stubEnv('NUXT_PUBLIC_SITE_URL', 'https://staging.viorp.com/')
    const response = await handle(new Request('https://viorp.com/api/status', {
      headers: { Origin: 'https://staging.viorp.com' },
    }))
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://staging.viorp.com')
    expect(await response.json()).toEqual({ ok: true })
  })

  it('rejects spoofed local and production origins', async () => {
    for (const origin of ['http://localhost.evil.test', 'https://viorp.com.evil.test', 'null']) {
      const response = await preflight(origin)
      expect(response.status).toBe(403)
      expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull()
    }
  })

  it('does not add credential headers for requests without an origin', async () => {
    const response = await handle(new Request('https://viorp.com/api/status'))
    expect(response.headers.get('Access-Control-Allow-Credentials')).toBeNull()
    expect(response.headers.get('Vary')).toBe('Origin')
  })
})
