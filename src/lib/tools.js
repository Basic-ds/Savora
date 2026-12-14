import { CATS, total, status, mood, rp } from './data.js'
// alat BACA saja; semua angka dihitung di sini, bukan oleh LLM
const mask = t => String(t).replace(/\S+@\S+/g, '[email]').replace(/\d[\d\s-]{7,}/g, '[nomor]')
export const TOOLS = {
  ringkasan: { label: 'Mengecek saldo dan anggaran', description: 'Saldo, batas belanja harian, sisa hari, anggaran per kategori (30 hari), target tabungan.', props: {},
    run: s => { const n = status(s); return { saldo: rp(s.saldo), batas_harian: rp(n.limit), terpakai_hari_ini: rp(n.spent), sisa_hari: n.days, kekurangan: rp(n.short), kondisi: mood(s),
      anggaran: CATS.map(c => ({ kategori: c, terpakai: rp(total(s, 'keluar', 30, c)), batas: rp(s.budget[c]) })), target: { nama: s.goal.name, terkumpul: rp(s.goal.have), total: rp(s.goal.target) } } } },
  transaksi: { label: 'Membaca riwayat transaksi', description: '20 transaksi terbaru, bisa disaring per kategori.', props: { kategori: { type: 'string', enum: CATS } },
    run: (s, { kategori } = {}) => [...s.tx].filter(t => !kategori || t.cat === kategori).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 20).map(t => ({ tanggal: t.d, jenis: t.type, kategori: t.cat, nominal: rp(t.amt), keterangan: mask(t.note) })) },
  simulasi_beli: { label: 'Mensimulasikan pembelian', description: 'Dampak pembelian terhadap batas harian.', props: { harga: { type: 'integer', minimum: 1 } },
    run: (s, { harga }) => { const n = status(s); if (!(harga > 0)) return { error: 'harga tidak valid' }
      return { harga: rp(harga), batas_sebelum: rp(n.limit), batas_sesudah: rp(Math.max(0, Math.floor((n.free - harga) / n.days))), kurang: rp(Math.max(0, harga - n.free)), sisa_hari: n.days } } },
}
// tombol aksi dipilih kode, tanpa token
export function actions(s) {
  const a = []
  if (['panik', 'waspada'].includes(mood(s))) a.push({ label: 'Cek budget', tab: 'Budget' })
  if (!s.tx.length) a.push({ label: 'Catat transaksi', tab: 'Activity' })
  if (s.goal.have < s.goal.target) a.push({ label: 'Atur tabungan', tab: 'Savings' })
  return a.slice(0, 2)
}
const format = (analisis, saran) => `Analisis: ${analisis}\n\nSaran: ${saran}`
const priceOf = text => Math.max(0, ...[...text.matchAll(/(\d[\d.]*(?:,\d+)?)\s*(juta|jt|ribu|rb)?/gi)].map(m => Math.round(Number(m[1].replace(/\./g, '').replace(',', '.')) * (/^(juta|jt)$/i.test(m[2]) ? 1e6 : m[2] ? 1e3 : 1))))
// dijawab kode tanpa LLM: "cukupkah uangku?" dan "mau beli X harga Y"; selain itu null
export function direct(text, s) {
  const q = text.trim(), price = priceOf(q), n = status(s)
  if (/^(aku |saya )?(mau|ingin|pengen|boleh)\b.*\bbeli\b/i.test(q) && price) {
    const r = TOOLS.simulasi_beli.run(s, { harga: price }), after = Math.max(0, Math.floor((n.free - price) / n.days))
    return { steps: [TOOLS.simulasi_beli.label], reply: format(`Batas harianmu berubah dari ${r.batas_sebelum} menjadi ${r.batas_sesudah} selama ${n.days} hari.`,
      price > n.free ? `Tunda dulu, uangmu kurang ${r.kurang}.` : after < n.limit / 2 ? 'Tunda sampai uang saku berikutnya, atau cari yang lebih murah.' : 'Masih aman, asal belanja harianmu mengikuti batas baru.') }
  }
  if (/^cukupkah uangku\??$/i.test(q)) return { steps: [TOOLS.ringkasan.label], reply: format(`Saldo ${rp(s.saldo)}, batas harian ${rp(n.limit)} untuk ${n.days} hari, hari ini terpakai ${rp(n.spent)}.`,
    n.short ? `Kamu kurang ${rp(n.short)}. Tunda belanja yang bukan kebutuhan.` : n.spent > n.limit ? 'Hari ini sudah lewat batas. Kurangi belanja besok.' : 'Cukup, kalau belanja harian tetap di bawah batas.') }
  return null
}
// cadangan saat LLM tidak bisa dipakai
export const offline = (text, s) => direct(text, s) || direct('Cukupkah uangku?', s)
