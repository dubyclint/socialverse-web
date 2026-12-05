import { serverSupabaseClient } from '#supabase/server'
import { requireStaff } from '~/server/utils/staff'
import type { Database } from '~/types/database.types'

export default defineEventHandler(async (event) => {
  await requireStaff(event, 'p2p')
  const supabase = await serverSupabaseClient<Database>(event)

  const { data, error } = await supabase
    .from('seller_profiles')
    .select('*')
    .order('granted_at', { ascending: false })

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return { sellers: data ?? [] }
})
