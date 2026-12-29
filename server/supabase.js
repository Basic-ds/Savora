import { createClient } from '@supabase/supabase-js'
import { createAuth } from './auth.js'

// null kalau .env belum diisi; aplikasi tetap jalan sebagai tamu
export function authFromEnv(env = process.env) {
  const { VITE_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: serviceKey } = env
  if (!url || !serviceKey) return null
  const opts = { auth: { persistSession: false, autoRefreshToken: false } }
  const admin = createClient(url, serviceKey, opts)
  // Gunakan instance client terpisah per verifikasi agar session in-memory admin tidak pernah tertimpa.
  const verifyEmailOtp = (email, token) => createClient(url, serviceKey, opts).auth.verifyOtp({ email, token, type: 'email' })
  return createAuth({ admin, verifyEmailOtp })
}
