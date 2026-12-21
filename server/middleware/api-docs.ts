/** /_openapi.json and /_docs: open in development; in production only with ?key=API_DOCS_KEY (or the x-docs-key header). */
export default defineEventHandler((event) => {
  const path = event.path.split('?')[0] ?? ''
  if (path !== '/_openapi.json' && !path.startsWith('/_docs')) return
  if (!import.meta.dev) {
    const expected = process.env.API_DOCS_KEY
    const given = String(getQuery(event).key || getRequestHeader(event, 'x-docs-key') || '')
    if (!expected || given !== expected) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }
})
