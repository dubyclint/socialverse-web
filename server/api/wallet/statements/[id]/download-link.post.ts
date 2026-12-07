import { readBody } from 'h3'
import { requireUser } from '~/server/utils/auth'
import { loadStatementForUser, signStatementDownload } from '~/server/utils/statement-document'

/** A 5-minute link to download the statement file (PDF or Word) without the app session. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = getRouterParam(event, 'id')!
  await loadStatementForUser(user.id, id)
  const format = (await readBody<{ format?: string }>(event).catch(() => null))?.format === 'word' ? 'word' : 'pdf'
  const t = signStatementDownload(user.id, id)
  return { url: `/api/wallet/statements/${id}/file?format=${format}&t=${encodeURIComponent(t)}` }
})
