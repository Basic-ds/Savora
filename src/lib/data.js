export const CATS = ['Makan', 'Transport', 'Kuliah', 'Hiburan', 'Lainnya']
export const COLORS = ['#27866B', '#3B78B8', '#7C5CB8', '#C4544D', '#A87415']
const DAY = 864e5, KEY = 'savora1'
const ymd = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
export const ago = n => ymd(new Date(Date.now() - n * DAY))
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
export const createId = (cryptoApi = globalThis.crypto) => {
  if (typeof cryptoApi?.randomUUID === 'function') return cryptoApi.randomUUID()
  if (typeof cryptoApi?.getRandomValues === 'function') {
    const bytes = cryptoApi.getRandomValues(new Uint8Array(16))
    bytes[6] = (bytes[6] & 0x0f) | 0x40
    bytes[8] = (bytes[8] & 0x3f) | 0x80
    const hex = [...bytes].map(b => b.toString(16).padStart(2, '0')).join('')
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}
const tx = (n, amt, cat, note, type = 'keluar') => ({ id: createId(), d: ago(n), amt, cat, note, type })
export const seed = () => ({ name: 'Mahasiswa', monthly: 1500000, saldo: 850000, next: ago(-14), bills: 150000, set: 100000,
  goal: { name: 'Laptop bekas', target: 3000000, have: 200000, due: ago(-168) },
  budget: { Makan: 600000, Transport: 200000, Kuliah: 150000, Hiburan: 150000, Lainnya: 100000 },
  tx: [tx(0, 18000, 'Makan', 'Nasi ayam'), tx(1, 135000, 'Hiburan', 'Nonton dan kopi'), tx(2, 22000, 'Transport', 'Ojek'), tx(3, 25000, 'Makan', 'Makan siang'), tx(9, 20000, 'Makan', 'Warteg'), tx(12, 1500000, 'Lainnya', 'Uang saku', 'masuk')] })
export const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || seed() } catch { return seed() } }
export const store = s => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* penyimpanan diblokir */ } }
export const total = (s, type, days, cat, skip = 0) => s.tx.filter(t => t.type === type && (!cat || t.cat === cat) && t.d > ago(days) && t.d <= ago(skip)).reduce((a, t) => a + t.amt, 0)
export function status(s) {
  const spent = s.tx.filter(t => t.d === ago(0) && t.type === 'keluar' && !t.imp).reduce((a, t) => a + t.amt, 0)
  const diff = Math.round((new Date(s.next) - new Date(ago(0))) / DAY), days = Math.max(1, diff)
  const free = s.saldo + spent - s.goal.have - s.bills - s.set
  return { spent, days, free, late: !(diff > 0), limit: Math.max(0, Math.floor(free / days)), short: Math.max(0, -free) }
}
export function mood(s) {
  const n = status(s), r = (u, m) => m > 0 ? u / m : u > 0 ? 2 : 0
  const worst = Math.max(r(n.spent, n.limit), ...CATS.map(c => r(total(s, 'keluar', 30, c), s.budget[c])))
  return n.short || worst > 1 ? 'panik' : worst >= .8 ? 'waspada' : s.goal.target && s.goal.have >= s.goal.target ? 'tercapai' : 'senang'
}
export const flow = (t, sign) => t.imp ? 0 : sign * (t.type === 'masuk' ? t.amt : t.type === 'keluar' ? -t.amt : 0)
// shortcut: kolom tidak boleh berisi koma atau titik koma
export const parseCSV = text => text.trim().split(/\r?\n/).map(l => {
  const [d, type, cat, a, note = ''] = l.split(/[,;]/).map(x => x.trim())
  return /^\d{4}-\d\d-\d\d$/.test(d) && ['masuk', 'keluar', 'pindah'].includes(type) && /^\d+$/.test(a) && +a > 0
    ? { id: createId(), d, type, cat: CATS.includes(cat) ? cat : 'Lainnya', amt: +a, note, imp: true } : null
})
