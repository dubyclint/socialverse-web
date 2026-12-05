import { requireWalletAdmin } from '~/server/utils/wallet'
import { getStatementSettings } from '~/server/utils/wallet-statements'

export default defineEventHandler(async (event) => {
  await requireWalletAdmin(event)
  return getStatementSettings()
})
