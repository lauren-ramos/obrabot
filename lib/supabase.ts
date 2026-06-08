import { createClient } from '@supabase/supabase-js'

// Cliente admin (service role) — uso EXCLUSIVO no servidor (rotas de API).
// Nunca importar em componentes client.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

export const supabaseConfigurado = Boolean(url && serviceKey)

export const supabaseAdmin = supabaseConfigurado
  ? createClient(url!, serviceKey!, { auth: { persistSession: false } })
  : null

export const ANEXOS_BUCKET = 'anexos'
