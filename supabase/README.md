# Menyiapkan Supabase

1. Buat proyek di supabase.com. Di bagian Data access:
   - **Enable Data API**: dicentang.
   - **Grant API access to new tables automatically**: dibiarkan mati (disarankan; `schema.sql` memberi hak akses secara eksplisit).
   - **Enable RLS on new tables automatically**: nyalakan (tambahan pengaman; `schema.sql` sudah mengaktifkan RLS sendiri).
2. SQL Editor: tempel isi `schema.sql`, lalu Run.
3. Authentication > Providers: aktifkan Email. Authentication > Sign In / Providers: panjang password minimal 8.
   Untuk demo, konfirmasi email boleh dimatikan (layanan email bawaan punya batas kirim yang ketat).
4. Project Settings > API: salin Project URL, kunci `anon` (di dashboard baru bernama Publishable key), dan kunci `service_role` (Secret key) ke `.env` di akar proyek:

       VITE_SUPABASE_URL=...
       VITE_SUPABASE_ANON_KEY=...
       SUPABASE_SERVICE_ROLE_KEY=...

`service_role` hanya untuk server. Jangan diberi awalan `VITE_`, jangan di-commit, jangan dibagikan.

## Uji keamanan data
Buat dua akun. Di SQL Editor jalankan sebagai akun A (`set local role authenticated; set local request.jwt.claim.sub = '<id A>';`)
lalu `select * from transactions;` harus hanya berisi baris milik A.
