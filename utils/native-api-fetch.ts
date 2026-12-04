export const createNativeApiFetch = (
  fetchImpl: typeof fetch,
  appUrl: URL,
  apiUrl: URL,
  getAccessToken: () => Promise<string | undefined>,
): typeof fetch => async (input, init) => {
  const original = new URL(input instanceof Request ? input.url : input, appUrl)
  if (original.protocol !== appUrl.protocol || original.host !== appUrl.host || !original.pathname.startsWith('/api/')) {
    return fetchImpl(input, init)
  }

  const target = new URL(apiUrl)
  target.pathname = original.pathname
  target.search = original.search
  const request = new Request(input instanceof Request ? input : target, init)
  const headers = new Headers(request.headers)
  if (!headers.has('Authorization')) {
    const token = await getAccessToken()
    if (token) headers.set('Authorization', `Bearer ${token}`)
  }
  return fetchImpl(new Request(target, request), { headers, credentials: 'omit', redirect: 'error' })
}
