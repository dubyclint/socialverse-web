import { appendResponseHeader, defineEventHandler, getRequestHeader, getRequestURL, isPreflightRequest, sendNoContent, setResponseHeaders } from 'h3'
import { allowedCorsOrigins } from '~/server/gateway/security/cors-origins'

export default defineEventHandler((event) => {
  if (!getRequestURL(event).pathname.startsWith('/api/')) return

  appendResponseHeader(event, 'Vary', 'Origin')
  const origin = getRequestHeader(event, 'Origin')
  if (!origin) return
  const preflight = isPreflightRequest(event)
  if (!allowedCorsOrigins().includes(origin)) {
    if (preflight) return sendNoContent(event, 403)
    return
  }

  setResponseHeaders(event, {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
  })
  if (preflight) {
    setResponseHeaders(event, {
      'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Acting-As-Actor-ID, X-Acting-As-Actor-Type',
      'Access-Control-Max-Age': '600',
    })
    return sendNoContent(event)
  }
})
