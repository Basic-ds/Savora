# Savora (React)

Butuh Node.js 20.19 atau lebih baru.

    npm install
    npm run dev

Buka alamat "Local" yang tampil di terminal. Server hanya menerima koneksi dari komputer ini.
Tes logika: `npm test`. Build produksi: `npm run build`.

Contoh CSV ada di `contoh.csv`. Data tersimpan di browser.

## Asisten AI

Chat lokal tersedia tanpa server atau API key. Untuk mengaktifkan jawaban Gemini:

1. Salin `.env.example` menjadi `.env`, lalu isi `GEMINI_API_KEY` dari Google AI Studio.
2. Jalankan `npm run server` di satu terminal dan `npm run dev` di terminal lain.
3. Aktifkan persetujuan di layar chat sebelum mengirim pesan ke Google Gemini.

Saat persetujuan aktif, pesan percakapan dan data keuangan dikirim ke Gemini.
Jangan gunakan data pribadi jika tidak ingin membagikannya. Tanpa persetujuan,
chat diproses secara lokal. Jangan bagikan server development ke jaringan yang
tidak dipercaya: pengguna jaringan yang sama dapat memakai kuota API.

Belum ada: login dan pembacaan PDF DANA.
