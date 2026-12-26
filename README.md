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
Belum ada: backend, login, LLM, dan pembacaan PDF DANA.

## Asisten AI
Mode lokal memakai jawaban cadangan; endpoint API dinonaktifkan di server lokal.
