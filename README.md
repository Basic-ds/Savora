# Savora (React)

Butuh Node.js 20.19 atau lebih baru.

    npm install
    npm run dev

`npm run dev` menampilkan alamat Local dan Network di terminal.
Untuk akses lokal saja, jalankan:

    npm run dev:local

Untuk menjalankan secara eksplisit di jaringan:

    npm run dev:network

Gunakan alamat "Network" dari perangkat pada jaringan yang sama. Akses jaringan
juga bergantung pada firewall komputer.
Tes logika: `npm test`. Build produksi: `npm run build`.

Contoh CSV ada di `contoh.csv`. Data tersimpan di browser.
Login/sinkronisasi Supabase opsional; pembacaan PDF DANA belum tersedia.
Budget menyediakan perencana tabungan, sisihan manual, dan sisihan otomatis saat
tanggal yang dipilih tiba; kebijakan saat saldo kurang dapat diatur di tab Tabungan.

## Asisten AI
Jalankan `npm run server` di satu terminal untuk API (`127.0.0.1:8787`), lalu
`npm run dev` di terminal lain untuk aplikasi. Vite meneruskan request `/api`
ke API lokal. Salin `.env.example` ke `.env`, lalu isi `GEMINI_API_KEY`.
`LLM_MODEL` dan `LLM_FALLBACK` dapat dipakai untuk mengatur model utama dan
cadangan. Jangan menaruh kunci
API dengan awalan `VITE_` karena nilainya akan masuk ke browser.

Setiap panggilan model mencatat format `model: jumlah token, durasi ms`;
jawaban cache mencatat `cache: 0 token`. API membatasi chat hingga 20 request per
menit. Ringkasan keuangan yang diperlukan untuk menjawab dikirim ke Gemini;
tanpa konfigurasi atau saat API tidak tersedia, aplikasi memakai jawaban lokal.
