// server/middleware/security.ts - security headers + API CORS for native shells
import { isAllowedOrigin } from '~/server/utils/cors-origins'

export default defineEventHandler((event) => {
  const res = event.node.res
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('X-XSS-Protection', '1; mode=block')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload')
  }

  const path = event.path || ''
  if (!path.startsWith('/api/') && !path.startsWith('/socket.io')) return
  const origin = getHeader(event, 'origin')
  if (!origin || !isAllowedOrigin(origin)) return

  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Access-Control-Allow-Credentials', 'true')
  res.setHeader('Vary', 'Origin')
  if (event.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', getHeader(event, 'access-control-request-headers') || 'Content-Type, Authorization, X-Acting-As-Actor-ID, X-Acting-As-Actor-Type')
    res.setHeader('Access-Control-Max-Age', '86400')
    res.statusCode = 204
    res.end()
  }
})
