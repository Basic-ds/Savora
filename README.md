# Savora (React)

Butuh Node.js 20.19 atau lebih baru.

    npm install
    npm run dev

Buka alamat "Network" yang tampil di terminal dari HP (Wi-Fi yang sama).
Tes logika: `npm test`. Build produksi: `npm run build`.

Contoh CSV ada di `contoh.csv`. Data tersimpan di browser.
Belum ada: backend, login, LLM, dan pembacaan PDF DANA.

## Asisten AI (agen baca)
1. Salin `.env.example` menjadi `.env`, isi `GEMINI_API_KEY` (buat di Google AI Studio).
   Paket gratis: isi percakapan dipakai Google, jadi gunakan data contoh.
2. Terminal 1: `npm run server`. Terminal 2: `npm run dev`.

Tanpa server atau kunci, chat memakai jawaban cadangan. Selama `npm run dev`
berjalan, orang di Wi-Fi yang sama bisa memakai chat (dan kuota API-mu).
