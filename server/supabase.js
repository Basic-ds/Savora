import { createClient } from '@supabase/supabase-js'
import { createAuth } from './auth.js'

// null kalau .env belum diisi; aplikasi tetap jalan sebagai tamu
export function authFromEnv(env = process.env) {
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: anonKey, SUPABASE_SERVICE_ROLE_KEY: serviceKey } = env
  if (!url || !anonKey || !serviceKey) return null
  const options = { auth: { persistSession: false, autoRefreshToken: false } }
  return createAuth({ admin: createClient(url, serviceKey, options), anon: createClient(url, anonKey, options) })
}
