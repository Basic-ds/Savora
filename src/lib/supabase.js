import { createClient } from '@supabase/supabase-js'
// kunci anon memang publik; keamanan data ada di Row Level Security. null kalau .env belum diisi (mode tamu saja)
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = import.meta.env
export const supabase = url && key ? createClient(url, key) : null
