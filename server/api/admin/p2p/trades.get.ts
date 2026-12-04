import { getServiceClient } from '~/server/utils/supabase-admin'
import { requireStaff } from '~/server/utils/staff'
import type { Database } from '~/types/database.types'

export default defineEventHandler(async (event) => {
  await requireStaff(event, 'p2p')
  const { status, limit } = getQuery(event) as {
    status?: Database['public']['Enums']['p2p_trade_status']
    limit?: string
  }
  const supabase = getServiceClient()

  let query = supabase
    .from('p2p_trades')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(Math.min(Number(limit) || 100, 500))

  if (status) query = query.eq('status', status)

  const { data, error } = await query
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return { trades: data ?? [] }
})
