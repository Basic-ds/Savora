export const CATS = ['Makan', 'Transport', 'Kuliah', 'Hiburan', 'Lainnya']
export const ACTIVITY_CATS = ['Makan & Minum', 'Transport', 'Belanja', 'Tagihan', 'Hiburan', 'Lainnya']
export const COLORS = ['#27866B', '#3B78B8', '#7C5CB8', '#C4544D', '#A87415']
export const CAT_COLORS = {
  'Makan & Minum': '#27866B',
  Makan: '#27866B',
  Transport: '#3B78B8',
  Belanja: '#D0743C',
  Tagihan: '#7C5CB8',
  Kuliah: '#7C5CB8',
  Hiburan: '#C4544D',
  Lainnya: '#A87415',
}
export const catColor = c => CAT_COLORS[c] || COLORS[CATS.indexOf(c)] || '#A87415'
export const budgetCat = c => c === 'Makan & Minum' ? 'Makan' : (c === 'Belanja' || c === 'Tagihan' ? 'Lainnya' : (CATS.includes(c) ? c : 'Lainnya'))
const DAY = 864e5, KEY = 'savora1'
const ymd = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
export const ago = n => ymd(new Date(Date.now() - n * DAY))
export const hhmm = (d = new Date()) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
export const txTime = t => {
  if (typeof t?.time === 'string' && /^\d{2}:\d{2}$/.test(t.time)) return t.time
  if (t?.at) { const d = new Date(t.at); if (!Number.isNaN(d.getTime())) return hhmm(d) }
  return ''
}
export const rp = n => (n < 0 ? '−' : '') + 'Rp' + Math.abs(Math.round(n)).toLocaleString('id-ID')
// rupiah bulat: titik hanya pemisah ribuan, koma dan huruf dibuang
export const money = v => { const s = String(v), d = s.replace(/\D/g, '').slice(0, 12); return d ? (s.trim()[0] === '-' ? '-' : '') + Number(d).toLocaleString('id-ID') : '' }
export const toNum = v => Number(money(v).replace(/\./g, ''))
export const words = n => {
  const x = Math.abs(n), [u, w] = x >= 1e9 ? [1e9, 'miliar'] : x >= 1e6 ? [1e6, 'juta'] : x >= 1e3 ? [1e3, 'ribu'] : [0, '']
  if (!u) return ''
  const q = Math.round(x / u * 100) / 100
  return (q * u !== x ? 'sekitar ' : '') + (n < 0 ? 'minus ' : '') + q.toLocaleString('id-ID') + ' ' + w
}
export const newId = (cryptoApi = globalThis.crypto) => {
  if (typeof cryptoApi?.randomUUID === 'function') return cryptoApi.randomUUID()
  const bytes = new Uint8Array(16)
  if (typeof cryptoApi?.getRandomValues === 'function') cryptoApi.getRandomValues(bytes)
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
const tx = (n, amt, cat, note, type = 'keluar') => ({ id: newId(), d: ago(n), amt, cat, note, type })
export const seed = () => ({ name: 'Mahasiswa', monthly: 1500000, saldoBase: { amount: 850000, at: new Date().toISOString() }, next: ago(-14), set: 100000,
  goal: { name: 'Laptop bekas', target: 3000000, have: 200000, due: ago(-168) },
  budget: { Makan: 600000, Transport: 200000, Kuliah: 150000, Hiburan: 150000, Lainnya: 100000 },
  tx: [tx(0, 18000, 'Makan', 'Nasi ayam'), tx(1, 135000, 'Hiburan', 'Nonton dan kopi'), tx(2, 22000, 'Transport', 'Ojek'), tx(3, 25000, 'Makan', 'Makan siang'), tx(9, 20000, 'Makan', 'Warteg'), tx(12, 1500000, 'Lainnya', 'Uang saku', 'masuk')] })
// data lama menyimpan saldo langsung; sekarang saldo = saldo dasar + transaksi yang dibuat sesudahnya
// nama tampilan: bebas dan boleh sama dengan orang lain, maksimal 20 karakter
export const NAME_MAX = 20
export const TEXT_MAX = 20
export const cleanName = v => String(v || '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim() || 'Mahasiswa'
export const cleanText = v => String(v || '').replace(/\s+/g, ' ').trim().slice(0, TEXT_MAX).trim()
// Tagihan belum dibayar sudah dihapus dari aplikasi; data lama membuangnya
export const migrate = s => { delete s.bills; if (!s.saldoBase) { s.saldoBase = { amount: Number(s.saldo) || 0, at: new Date().toISOString() }; delete s.saldo } return s }
export const load = () => { try { return migrate(JSON.parse(localStorage.getItem(KEY)) || seed()) } catch { return seed() } }
export const store = s => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* penyimpanan diblokir */ } }
export const total = (s, type, days, cat, skip = 0) => s.tx.filter(t => t.type === type && (!cat || t.cat === cat) && t.d > ago(days) && t.d <= ago(skip)).reduce((a, t) => a + t.amt, 0)
export const BUDGET_SHARES = { 'Makan & Minum': 0.35, Transport: 0.15, Belanja: 0.15, Tagihan: 0.15, Hiburan: 0.1, Lainnya: 0.1 }
export const budgetAlloc = s => s.budgetAlloc
  ? Object.fromEntries(ACTIVITY_CATS.map(c => [c, Number(s.budgetAlloc[c]) || 0]))
  : {
      'Makan & Minum': Number(s.budget?.Makan) || 0,
      Transport: Number(s.budget?.Transport) || 0,
      Belanja: 0,
      Tagihan: Number(s.budget?.Kuliah) || 0,
      Hiburan: Number(s.budget?.Hiburan) || 0,
      Lainnya: Number(s.budget?.Lainnya) || 0,
    }
export const toLegacyBudget = alloc => ({
  Makan: Number(alloc['Makan & Minum']) || 0,
  Transport: Number(alloc.Transport) || 0,
  Kuliah: Number(alloc.Tagihan) || 0,
  Hiburan: Number(alloc.Hiburan) || 0,
  Lainnya: (Number(alloc.Belanja) || 0) + (Number(alloc.Lainnya) || 0),
})
export const budgetSpent = (s, cat, days = 30, skip = 0) => s.tx.filter(t => t.type === 'keluar' && budgetCat(t.cat) === cat && t.d > ago(days) && t.d <= ago(skip)).reduce((a, t) => a + t.amt, 0)
export const activityCat = c => c === 'Makan' ? 'Makan & Minum' : (ACTIVITY_CATS.includes(c) ? c : 'Lainnya')
export const activitySpent = (s, cat, days = 30, skip = 0) => s.tx.filter(t => !t.deleted && t.type === 'keluar' && activityCat(t.cat) === cat && t.d > ago(days) && t.d <= ago(skip)).reduce((a, t) => a + t.amt, 0)
export function spentByCat(s, days = 30) {
  const map = new Map(ACTIVITY_CATS.map(c => [c, 0]))
  for (const t of s.tx) {
    if (t.deleted || t.type !== 'keluar' || t.d <= ago(days) || t.d > ago(0)) continue
    const key = activityCat(t.cat)
    map.set(key, (map.get(key) || 0) + t.amt)
  }
  return ACTIVITY_CATS.map(name => ({ name, value: map.get(name) || 0, color: catColor(name) })).sort((a, b) => b.value - a.value)
}
export function status(s) {
  const spent = s.tx.filter(t => t.d === ago(0) && t.type === 'keluar' && !t.imp).reduce((a, t) => a + t.amt, 0)
  const diff = Math.round((new Date(s.next) - new Date(ago(0))) / DAY), days = Math.max(1, diff)
  const free = balance(s) + spent - s.goal.have - s.set
  return { spent, days, free, late: !(diff > 0), limit: Math.max(0, Math.floor(free / days)), short: Math.max(0, -free) }
}
export function mood(s) {
  const n = status(s), r = (u, m) => m > 0 ? u / m : u > 0 ? 2 : 0
  const worst = Math.max(r(n.spent, n.limit), ...CATS.map(c => r(budgetSpent(s, c, 30), s.budget[c])))
  return n.short || worst > 1 ? 'panik' : worst >= .8 ? 'waspada' : s.goal.target && s.goal.have >= s.goal.target ? 'tercapai' : 'senang'
}
// transaksi tanpa waktu buat (data lama) dan transaksi impor tidak mengubah saldo; yang dihapus diabaikan
export const balance = s => s.saldoBase.amount + s.tx.reduce((sum, t) => sum + (!t.deleted && (t.at || '') >= s.saldoBase.at ? flow(t, 1) : 0), 0)
export const flow = (t, sign) => t.imp ? 0 : sign * (t.type === 'masuk' ? t.amt : t.type === 'keluar' ? -t.amt : 0)
// shortcut: kolom tidak boleh berisi koma atau titik koma
export const parseCSV = text => text.trim().split(/\r?\n/).map(l => {
  const [d, type, cat, a, note = ''] = l.split(/[,;]/).map(x => x.trim())
  return /^\d{4}-\d\d-\d\d$/.test(d) && ['masuk', 'keluar', 'pindah'].includes(type) && /^\d+$/.test(a) && +a > 0
    ? { id: newId(), d, type, cat: CATS.includes(cat) || ACTIVITY_CATS.includes(cat) ? cat : 'Lainnya', amt: +a, note, imp: true } : null
})
