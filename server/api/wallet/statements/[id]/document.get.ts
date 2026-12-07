import { getQuery, setHeader } from 'h3'
import { requireUser } from '~/server/utils/auth'
import { loadStatementForUser, renderStatementHtml } from '~/server/utils/statement-document'

/** Branded statement as printable HTML, or a Word .doc with `format=word`. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const q = getQuery(event)
  const isWord = q.format === 'word'
  const doc = await loadStatementForUser(user.id, getRouterParam(event, 'id')!)
  const html = renderStatementHtml(doc, { isWord, print: Boolean(q.print) })

  if (isWord) {
    setHeader(event, 'Content-Type', 'application/msword; charset=utf-8')
    setHeader(event, 'Content-Disposition', `attachment; filename="viorp-statement-${doc.st.statement_code}.doc"`)
  } else {
    setHeader(event, 'Content-Type', 'text/html; charset=utf-8')
  }
  setHeader(event, 'Cache-Control', 'private, no-store')
  return html
})
