import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

export const supabaseConfigurado = Boolean(url && serviceKey)

export const supabaseAdmin = supabaseConfigurado
  ? createClient(url!, serviceKey!, { auth: { persistSession: false } })
  : null

export const ANEXOS_BUCKET = 'anexos'
