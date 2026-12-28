import { createClient } from '@supabase/supabase-js'
import { createAuth } from './auth.js'

// null kalau .env belum diisi; aplikasi tetap jalan sebagai tamu
export function authFromEnv(env = process.env) {
  const { VITE_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: serviceKey } = env
  if (!url || !serviceKey) return null
  return createAuth({ admin: createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } }) })
}

