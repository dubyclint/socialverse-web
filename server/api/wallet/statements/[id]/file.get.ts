import { getQuery, setHeader } from 'h3'
import { requireUser } from '~/server/utils/auth'
import { loadStatementForUser, renderStatementHtml, verifyStatementDownload } from '~/server/utils/statement-document'
import { renderStatementPdf } from '~/server/utils/statement-pdf'

/**
 * Statement as a downloadable file: `format=pdf` (default) or `format=word`.
 * Authorised by the session, or by a short-lived `t` link token so the native
 * app can hand the download to the system browser.
 */
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const q = getQuery(event)
  const userId = (typeof q.t === 'string' && verifyStatementDownload(q.t, id)) || (await requireUser(event)).id
  const doc = await loadStatementForUser(userId, id)
  const name = `viorp-statement-${doc.st.statement_code}`
  setHeader(event, 'Cache-Control', 'private, no-store')
  if (q.format === 'word') {
    setHeader(event, 'Content-Type', 'application/msword; charset=utf-8')
    setHeader(event, 'Content-Disposition', `attachment; filename="${name}.doc"`)
    return renderStatementHtml(doc, { isWord: true })
  }
  setHeader(event, 'Content-Type', 'application/pdf')
  setHeader(event, 'Content-Disposition', `attachment; filename="${name}.pdf"`)
  return await renderStatementPdf(doc)
})
