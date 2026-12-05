// /api/v1/* is the stable, versioned API surface (DEPLOYMENT.md). v1 maps onto the
// current handlers; a breaking change ships as /api/v2/<route> beside it.
export default defineEventHandler((event) => {
  const path = event.path || ''
  if (!path.startsWith('/api/v1/')) return
  const rewritten = '/api/' + path.slice('/api/v1/'.length)
  ;(event as unknown as { _path?: string })._path = rewritten
  event.node.req.url = rewritten
})
