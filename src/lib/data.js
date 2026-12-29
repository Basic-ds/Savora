export const CATS = ['Makan', 'Transport', 'Kuliah', 'Hiburan', 'Lainnya']
export const ACTIVITY_CATS = ['Makan & Minum', 'Transport', 'Belanja', 'Tagihan', 'Hiburan', 'Lainnya']
export const COLORS = ['#27866B', '#3B78B8', '#7C5CB8', '#C4544D', '#D9B300']
export const CAT_COLORS = {
  'Makan & Minum': '#27866B',
  Makan: '#27866B',
  Transport: '#3B78B8',
  Belanja: '#D0743C',
  Tagihan: '#7C5CB8',
  Kuliah: '#7C5CB8',
  Hiburan: '#C4544D',
  Lainnya: '#D9B300',
}
export const catColor = c => CAT_COLORS[c] || COLORS[CATS.indexOf(c)] || '#D9B300'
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
export const pct = (v, max) => max ? Math.round(v / max * 100) + '%' : '–'
// rupiah bulat: titik hanya pemisah ribuan, koma dan huruf dibuang
export const money = v => { const s = String(v), d = s.replace(/\D/g, '').slice(0, 12); return d ? (s.trim()[0] === '-' ? '-' : '') + Number(d).toLocaleString('id-ID') : '' }
export const toNum = v => Number(money(v).replace(/\./g, ''))
export const words = n => {
  const x = Math.abs(n), [u, w] = x >= 1e9 ? [1e9, 'miliar'] : x >= 1e6 ? [1e6, 'juta'] : x >= 1e3 ? [1e3, 'ribu'] : [0, '']
  if (!u) return ''
  const q = Math.round(x / u * 100) / 100
  return (q * u !== x ? 'sekitar ' : '') + (n < 0 ? 'minus ' : '') + q.toLocaleString('id-ID') + ' ' + w
}
const newId = () => globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `tx_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
const tx = (id, n, amt, cat, note, type = 'keluar') => ({ id: `00000000-0000-4000-8000-00000000000${id}`, d: ago(n), amt, cat, note, type })
export const seed = () => ({ name: 'Guest', monthly: 1500000, saldoBase: { amount: 850000, at: new Date().toISOString() }, next: ago(-14), set: 100000,
  goal: { name: 'Laptop bekas', target: 3000000, have: 200000, due: ago(-168) },
  budget: { Makan: 600000, Transport: 200000, Kuliah: 150000, Hiburan: 150000, Lainnya: 100000 },
  tx: [tx(1, 0, 18000, 'Makan', 'Nasi ayam'), tx(2, 1, 135000, 'Hiburan', 'Nonton dan kopi'), tx(3, 2, 22000, 'Transport', 'Ojek'), tx(4, 3, 25000, 'Makan', 'Makan siang'), tx(5, 9, 20000, 'Makan', 'Warteg'), tx(6, 12, 1500000, 'Lainnya', 'Uang saku', 'masuk')] })
// data lama menyimpan saldo langsung; sekarang saldo = saldo dasar + transaksi yang dibuat sesudahnya
// nama tampilan: bebas dan boleh sama dengan orang lain, maksimal 20 karakter
export const NAME_MAX = 20
export const TEXT_MAX = 20
export const cleanName = v => String(v || '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim() || 'Guest'
export const cleanText = v => String(v || '').replace(/\s+/g, ' ').trim().slice(0, TEXT_MAX).trim()
export const migrate = s => {
  if (!s.name || s.name === 'Mahasiswa') s.name = 'Guest'
  if (!s.saldoBase) { s.saldoBase = { amount: Number(s.saldo) || 0, at: new Date().toISOString() }; delete s.saldo }
  delete s.bills
  if (s.autoSave && typeof s.autoSave === 'object') {
    s.autoSave = {
      enabled: Boolean(s.autoSave.enabled),
      amount: Math.max(0, Number(s.autoSave.amount) || 0),
      source: 'saldo',
      dateMode: s.autoSave.dateMode === 'custom' ? 'custom' : 'next',
      dueDate: typeof s.autoSave.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.autoSave.dueDate) ? s.autoSave.dueDate : (s.next || ago(-14)),
      onShortage: ['partial', 'skip', 'ask'].includes(s.autoSave.onShortage) ? s.autoSave.onShortage : 'partial',
      lastRunFor: typeof s.autoSave.lastRunFor === 'string' ? s.autoSave.lastRunFor : null,
      pending: s.autoSave.pending && typeof s.autoSave.pending === 'object' ? s.autoSave.pending : null,
    }
  }
  return s
}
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
export function budgetSavings(s) {
  const savedForPeriod = (s.tx || []).filter(t => !t.deleted && t.autoSave && t.type === 'keluar' && t.periodFor && t.periodFor === s.next).reduce((a, t) => a + t.amt, 0)
  const targetDate = s.autoSave?.dateMode === 'custom' && s.autoSave.dueDate ? s.autoSave.dueDate : s.next
  const autoSavedThisTarget = s.autoSave?.enabled && s.autoSave.lastRunFor === targetDate
    ? (Number(s.autoSave.amount) || Number(s.set) || 0)
    : 0
  return Math.max(Number(s.set) || 0, savedForPeriod, autoSavedThisTarget)
}
export function budgetBase(s) {
  const monthly = Number(s.monthly) || 0
  return s.deductBudget ? Math.max(0, monthly - budgetSavings(s)) : monthly
}
export function effectiveBudgetAlloc(s) {
  const alloc = budgetAlloc(s)
  if (!s.deductBudget) return alloc
  const rawTotal = ACTIVITY_CATS.reduce((a, c) => a + (alloc[c] || 0), 0)
  const sav = budgetSavings(s)
  if (rawTotal <= 0 || sav <= 0) return alloc
  const target = Math.max(0, rawTotal - sav)
  if (target === 0) return Object.fromEntries(ACTIVITY_CATS.map(c => [c, 0]))
  const ratio = target / rawTotal
  const out = {}
  const nonZero = ACTIVITY_CATS.filter(c => (alloc[c] || 0) > 0)
  let remaining = target
  nonZero.forEach((c, idx) => {
    const val = idx === nonZero.length - 1 ? remaining : Math.floor((alloc[c] || 0) * ratio)
    out[c] = Math.max(0, val)
    remaining -= out[c]
  })
  ACTIVITY_CATS.forEach(c => { if (!(c in out)) out[c] = 0 })
  return out
}
export const budgetSpent = (s, cat, days = 30, skip = 0) => s.tx.filter(t => !t.deleted && !t.autoSave && t.type === 'keluar' && budgetCat(t.cat) === cat && t.d > ago(days) && t.d <= ago(skip)).reduce((a, t) => a + t.amt, 0)
export const activityCat = c => c === 'Makan' ? 'Makan & Minum' : (ACTIVITY_CATS.includes(c) ? c : 'Lainnya')
export const activitySpent = (s, cat, days = 30, skip = 0) => s.tx.filter(t => !t.deleted && !t.autoSave && t.type === 'keluar' && activityCat(t.cat) === cat && t.d > ago(days) && t.d <= ago(skip)).reduce((a, t) => a + t.amt, 0)
export function spentByCat(s, days = 30) {
  const map = new Map(ACTIVITY_CATS.map(c => [c, 0]))
  for (const t of s.tx) {
    if (t.deleted || t.autoSave || t.type !== 'keluar' || t.d <= ago(days) || t.d > ago(0)) continue
    const key = activityCat(t.cat)
    map.set(key, (map.get(key) || 0) + t.amt)
  }
  return ACTIVITY_CATS.map(name => ({ name, value: map.get(name) || 0, color: catColor(name) })).sort((a, b) => b.value - a.value)
}
export function status(s) {
  const spent = s.tx.filter(t => !t.deleted && !t.autoSave && t.d === ago(0) && t.type === 'keluar' && !t.imp).reduce((a, t) => a + t.amt, 0)
  const autoSaved = s.tx.filter(t => !t.deleted && t.autoSave && t.type === 'keluar').reduce((a, t) => a + t.amt, 0)
  const savedForPeriod = s.tx.filter(t => !t.deleted && t.autoSave && t.type === 'keluar' && t.periodFor && t.periodFor === s.next).reduce((a, t) => a + t.amt, 0)
  const reserve = s.deductSet === false ? 0 : Math.max(0, (s.set || 0) - savedForPeriod)
  const diff = Math.round((new Date(s.next) - new Date(ago(0))) / DAY), days = Math.max(1, diff)
  const free = balance(s) + spent - Math.max(0, s.goal.have - autoSaved) - reserve
  return { spent, days, free, late: !(diff > 0), limit: Math.max(0, Math.floor(free / days)), short: Math.max(0, -free) }
}
export function mood(s) {
  const n = status(s), r = (u, m) => m > 0 ? u / m : u > 0 ? 2 : 0
  const worst = Math.max(r(n.spent, n.limit), ...CATS.map(c => r(budgetSpent(s, c, 30), s.budget[c])))
  return n.short || worst > 1 ? 'panik' : worst >= .8 ? 'waspada' : s.goal.target && s.goal.have >= s.goal.target ? 'tercapai' : 'senang'
}
// Mood maskot dan ringkasan batas harian mengikuti persentase pemakaian.
export function dailyMood(s) {
  const n = status(s), left = n.limit - n.spent
  if (n.late) return { mood: 'waspada', label: 'Perlu diperbarui', pct: null, spent: n.spent, limit: n.limit, left, late: true, accent: '#D0743C', message: 'Perbarui tanggal uang saku di Budget.' }
  if (n.limit <= 0) {
    if (n.spent > 0) return { mood: 'panik', label: 'Lewat batas', pct: null, spent: n.spent, limit: 0, left, late: false, accent: '#C4544D', message: `Pengeluaran hari ini melewati batas ${rp(0)}.` }
    return { mood: 'senang', label: 'Aman', pct: 0, spent: 0, limit: 0, left: 0, late: false, accent: '#3B8A5B', message: 'Belum ada pengeluaran hari ini.' }
  }
  const raw = (n.spent / n.limit) * 100, pct = Math.round(raw)
  if (raw < 50) return { mood: 'tercapai', label: 'Sangat hemat', pct, spent: n.spent, limit: n.limit, left, late: false, accent: '#27866B', message: `Masih aman sisa ${rp(left)} hari ini.` }
  if (raw < 80) return { mood: 'senang', label: 'Aman', pct, spent: n.spent, limit: n.limit, left, late: false, accent: '#3B8A5B', message: `Masih aman sisa ${rp(left)} hari ini.` }
  if (raw <= 100) return { mood: 'waspada', label: 'Waspada', pct, spent: n.spent, limit: n.limit, left, late: false, accent: '#D0743C', message: left > 0 ? `Mendekati batas, sisa ${rp(left)} hari ini.` : 'Pas di batas harian hari ini.' }
  return { mood: 'panik', label: 'Lewat batas', pct, spent: n.spent, limit: n.limit, left, late: false, accent: '#C4544D', message: `Lewat batas harian sebesar ${rp(-left)}.` }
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
