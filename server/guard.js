// pagar angka: jawaban bebas dari AI hanya boleh memuat angka rupiah yang berasal dari DATA, hasil alat, atau pesan pengguna
const UNIT = { juta: 1e6, jt: 1e6, ribu: 1e3, rb: 1e3 }
// "Rp29.857", "Rp850000", atau 1.500.000; angka kecil (tahun, hari, bulan) tidak diperiksa
export const rupiahIn = text => [...String(text).matchAll(/Rp\s?(\d[\d.]*)|\b(\d{1,3}(?:\.\d{3})+)\b/g)].map(m => Number((m[1] || m[2]).replace(/\./g, ''))).filter(n => n >= 1000)
// ucapan pengguna: "300 ribu", "2 juta", "300.000"
export const spokenIn = text => [...String(text).matchAll(/(\d[\d.]*(?:,\d+)?)\s*(juta|jt|ribu|rb)?/gi)]
  .map(m => Math.round(Number(m[1].replace(/\./g, '').replace(',', '.')) * (UNIT[(m[2] || '').toLowerCase()] || 1))).filter(n => n >= 1000)
export function numbersOk(reply, evidence, spoken = []) {
  const allowed = new Set([...evidence.flatMap(rupiahIn), ...spoken.flatMap(spokenIn)])
  return rupiahIn(reply).every(n => allowed.has(n))
}
