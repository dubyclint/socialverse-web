import { createApp, toWebHandler } from 'h3'
import { expect, it } from 'vitest'
import cacheHeaders from '~/server/gateway/security/cache-headers'

const handle = toWebHandler(createApp()
  .use(cacheHeaders)
  .use(() => ({ ok: true })))

it.each(['/sw.js', '/register-sw.js', '/styles.css'])('does not mark %s immutable', async (path) => {
  const response = await handle(new Request(`https://viorp.com${path}`))
  expect(response.headers.get('Cache-Control')).toBeNull()
})

it.each(['/api/wallet/balance', '/api/admin/stats', '/api/chat/messages'])('does not cache %s', async (path) => {
  const response = await handle(new Request(`https://viorp.com${path}`))
  expect(response.headers.get('Cache-Control')).toContain('no-store')
})
