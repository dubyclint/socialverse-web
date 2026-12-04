import { describe, expect, it, vi } from 'vitest'
import { createNativeApiFetch } from '~/utils/native-api-fetch'

describe('bundled native API transport', () => {
  it.each(['http://localhost', 'capacitor://localhost'])('routes local API calls from %s with bearer auth', async (origin) => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(new Response())
    const fetchApi = createNativeApiFetch(send, new URL(`${origin}/feed`), new URL('https://api.example.test'), async () => 'test-token')
    await fetchApi('/api/posts?q=1', { method: 'POST', body: 'payload', headers: { 'Content-Type': 'text/plain' } })

    const [input, init] = send.mock.calls[0]!
    expect(input).toBeInstanceOf(Request)
    const request = input as Request
    expect(request.url).toBe('https://api.example.test/api/posts?q=1')
    expect(request.method).toBe('POST')
    expect(await request.text()).toBe('payload')
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer test-token')
    expect(new Headers(init?.headers).get('Content-Type')).toBe('text/plain')
    expect(init?.credentials).toBe('omit')
    expect(init?.redirect).toBe('error')
  })

  it('does not send native credentials to assets, other APIs, or other custom schemes', async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(new Response())
    const getAccessToken = vi.fn(async () => 'test-token')
    const fetchApi = createNativeApiFetch(send, new URL('capacitor://localhost'), new URL('https://api.example.test'), getAccessToken)

    for (const input of ['/_nuxt/app.js', 'https://external.test/api/posts', 'other://localhost/api/posts']) {
      await fetchApi(input)
      expect(send).toHaveBeenLastCalledWith(input, undefined)
    }
    expect(getAccessToken).not.toHaveBeenCalled()
  })
})
