import { ACTIVITY_CATS, budgetAlloc, toLegacyBudget, ago, balance, hhmm, rp, toNum } from './data.js'
const normCat = c => c === 'Makan' ? 'Makan & Minum' : c === 'Kuliah' ? 'Tagihan' : (ACTIVITY_CATS.includes(c) ? c : null)

// Proposal = { id: string, type: string, payload: object }
// type: 'tx.add' | 'tx.edit' | 'tx.delete' | 'budget.set' | 'goal.set' | 'profile.set'
// Server TIDAK mengubah apa pun; browser memvalidasi ulang dengan check()
// lalu menerapkan dengan apply() hanya setelah pengguna menekan Setujui.

const ADD_TYPES = ['masuk', 'keluar']
const EDIT_TYPES = ['masuk', 'keluar', 'pindah']
const DATE = /^\d{4}-\d\d-\d\d$/
const newId = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `prop_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`)
const clone = s => JSON.parse(JSON.stringify(s))
const describeTx = t => `${rp(t.amt)} ${t.type} ${t.cat}${t.note ? ` "${t.note}"` : ''} · ${t.d}`

// angka rupiah: harus ada, >= min, maksimal 12 digit
const rupiah = (v, min) => {
  if (v === undefined || v === null || v === '') return { err: 'nominal wajib ada' }
  const n = toNum(v)
  if (n < min) return { err: 'nominal tidak valid' }
  if (String(Math.abs(n)).length > 12) return { err: 'nominal maksimal 12 digit' }
  return { n }
}

export function check(s, p) {
  const r = checkType(s, p)
  // usulan yang tidak mengubah apa pun tidak boleh jadi kartu kosong
  if (r.ok && ['goal.set', 'profile.set', 'budget.set'].includes(p.type) && r.before === r.after) return { ok: false, error: 'tidak ada yang berubah dari data saat ini' }
  return r
}

function checkType(s, p) {
  if (!p || !p.type) return { ok: false, error: 'type wajib ada' }
  const pl = p.payload || {}
  switch (p.type) {
    case 'tx.add': return checkTxAdd(s, pl)
    case 'tx.edit': return checkTxEdit(s, pl)
    case 'tx.delete': return checkTxDelete(s, pl)
    case 'budget.set': return checkBudgetSet(s, pl)
    case 'goal.set': return checkGoalSet(s, pl)
    case 'profile.set': return checkProfileSet(s, pl)
    default: return { ok: false, error: `tipe ${p.type} tidak dikenal` }
  }
}

function checkTxAdd(s, p) {
  const r = rupiah(p.amt, 1)
  if (r.err) return { ok: false, error: r.err }
  if (!ADD_TYPES.includes(p.type)) return { ok: false, error: 'type harus "masuk" atau "keluar"' }
  const cat = normCat(p.cat)
  if (!cat) return { ok: false, error: 'kategori tidak valid' }
  if (p.d !== undefined && !DATE.test(p.d)) return { ok: false, error: 'tanggal tidak valid' }
  const tx = { amt: r.n, type: p.type, cat, note: String(p.note || ''), d: p.d || ago(0) }
  return { ok: true, before: '', after: `Catat ${describeTx(tx)}` }
}

function checkTxEdit(s, p) {
  if (!p.id) return { ok: false, error: 'id wajib ada untuk tx.edit' }
  if (!p.patch || typeof p.patch !== 'object' || !Object.keys(p.patch).length) return { ok: false, error: 'patch wajib ada untuk tx.edit' }
  const old = s.tx.find(t => t.id === p.id)
  if (!old) return { ok: false, error: 'transaksi tidak ditemukan' }
  const patch = { ...p.patch }
  if (patch.amt !== undefined) {
    const r = rupiah(patch.amt, 1)
    if (r.err) return { ok: false, error: `amount patch: ${r.err}` }
    patch.amt = r.n
  }
  if (patch.cat !== undefined) {
    const cat = normCat(patch.cat)
    if (!cat) return { ok: false, error: 'kategori patch tidak valid' }
    patch.cat = cat
  }
  if (patch.type !== undefined && !EDIT_TYPES.includes(patch.type)) return { ok: false, error: 'type patch tidak valid' }
  if (patch.d !== undefined && !DATE.test(patch.d)) return { ok: false, error: 'tanggal patch tidak valid' }
  const merged = { ...old, ...patch }
  return { ok: true, before: describeTx(old), after: describeTx(merged) }
}

function checkTxDelete(s, p) {
  if (!p.id) return { ok: false, error: 'id wajib ada untuk tx.delete' }
  const old = s.tx.find(t => t.id === p.id)
  if (!old) return { ok: false, error: 'transaksi tidak ditemukan' }
  return { ok: true, before: describeTx(old), after: '(dihapus)' }
}

function checkBudgetSet(s, p) {
  const cat = normCat(p.cat)
  if (!cat) return { ok: false, error: 'kategori tidak valid' }
  const r = rupiah(p.amt, 0)
  if (r.err) return { ok: false, error: r.err }
  const alloc = budgetAlloc(s)
  return { ok: true, before: `Anggaran ${cat}: ${rp(alloc[cat] ?? 0)}`, after: `Anggaran ${cat}: ${rp(r.n)}` }
}

const PROFILE_FIELDS = [['monthly', 'Uang bulanan', rp], ['saldo', 'Saldo', rp], ['set', 'Sisihan', rp], ['next', 'Uang saku berikutnya', v => v]]
const GOAL_FIELDS = [['name', 'Nama target', v => v], ['target', 'Target', rp], ['have', 'Terkumpul', rp], ['due', 'Tenggat', v => v]]

function diffLines(current, p, fields) {
  const before = [], after = []
  for (const [key, label, fmt] of fields) {
    if (p[key] === undefined || String(current[key]) === String(p[key])) continue
    before.push(`${label}: ${fmt(current[key])}`)
    after.push(`${label}: ${fmt(p[key])}`)
  }
  return { before: before.join('\n'), after: after.join('\n') }
}

function checkGoalSet(s, p) {
  if (!GOAL_FIELDS.some(([k]) => p[k] !== undefined)) return { ok: false, error: 'goal.set kosong' }
  for (const k of ['target', 'have']) {
    if (p[k] === undefined) continue
    const r = rupiah(p[k], 0)
    if (r.err) return { ok: false, error: `${k}: ${r.err}` }
  }
  if (p.due !== undefined && !DATE.test(p.due)) return { ok: false, error: 'tenggat tidak valid' }
  return { ok: true, ...diffLines(s.goal, p, GOAL_FIELDS) }
}

function checkProfileSet(s, p) {
  if (!PROFILE_FIELDS.some(([k]) => p[k] !== undefined)) return { ok: false, error: 'profile.set kosong' }
  for (const k of ['monthly', 'saldo', 'set']) {
    if (p[k] === undefined) continue
    const r = rupiah(p[k], 0)
    if (r.err) return { ok: false, error: `${k}: ${r.err}` }
  }
  if (p.next !== undefined && !DATE.test(p.next)) return { ok: false, error: 'tanggal tidak valid' }
  return { ok: true, ...diffLines({ ...s, saldo: balance(s) }, p, PROFILE_FIELDS) }
}

export function apply(s, p) {
  const pl = p.payload || {}
  const next = clone(s)
  switch (p.type) {
    case 'tx.add': return applyTxAdd(next, pl)
    case 'tx.edit': return applyTxEdit(next, pl)
    case 'tx.delete': return applyTxDelete(next, pl)
    case 'budget.set': return applyBudgetSet(next, pl)
    case 'goal.set': return applyGoalSet(next, pl)
    case 'profile.set': return applyProfileSet(next, pl)
    default: return { state: next, undo: c => c }
  }
}

function applyTxAdd(s, p) {
  const now = new Date(), cat = normCat(p.cat) || p.cat
  const tx = { id: newId(), d: p.d || ago(0), time: hhmm(now), amt: toNum(p.amt), type: p.type, cat, note: String(p.note || ''), imp: false, at: now.toISOString() }
  s.tx.push(tx)
  return {
    state: s,
    undo: current => {
      const c = clone(current)
      c.tx = c.tx.filter(t => t.id !== tx.id)
      return c
    }
  }
}

function applyTxEdit(s, p) {
  const i = s.tx.findIndex(t => t.id === p.id)
  if (i === -1) return { state: s, undo: c => c }
  const old = { ...s.tx[i] }
  const merged = { ...old }
  if (p.patch.amt !== undefined) merged.amt = toNum(p.patch.amt)
  if (p.patch.type !== undefined) merged.type = p.patch.type
  if (p.patch.cat !== undefined) merged.cat = normCat(p.patch.cat) || p.patch.cat
  if (p.patch.note !== undefined) merged.note = String(p.patch.note)
  if (p.patch.d !== undefined) merged.d = p.patch.d
  s.tx[i] = merged
  return {
    state: s,
    undo: current => {
      const c = clone(current)
      const j = c.tx.findIndex(t => t.id === p.id)
      if (j === -1) return c
      c.tx[j] = { ...old }
      return c
    }
  }
}

function applyTxDelete(s, p) {
  const i = s.tx.findIndex(t => t.id === p.id)
  if (i === -1) return { state: s, undo: c => c }
  const [deleted] = s.tx.splice(i, 1)
  return {
    state: s,
    undo: current => {
      const c = clone(current)
      if (!c.tx.some(t => t.id === deleted.id)) {
        c.tx.splice(Math.min(i, c.tx.length), 0, { ...deleted })
      }
      return c
    }
  }
}

function applyBudgetSet(s, p) {
  const cat = normCat(p.cat)
  if (!cat) return { state: s, undo: c => c }
  const hadAlloc = Boolean(s.budgetAlloc)
  const oldAlloc = hadAlloc ? { ...s.budgetAlloc } : undefined
  const oldBudget = { ...s.budget }
  const nextAlloc = { ...budgetAlloc(s), [cat]: toNum(p.amt) }
  s.budgetAlloc = nextAlloc
  s.budget = toLegacyBudget(nextAlloc)
  return {
    state: s,
    undo: current => {
      const c = clone(current)
      if (hadAlloc) c.budgetAlloc = oldAlloc
      else delete c.budgetAlloc
      c.budget = oldBudget
      return c
    }
  }
}

function applyGoalSet(s, p) {
  const old = { ...s.goal }
  if (p.name !== undefined) s.goal.name = p.name
  if (p.target !== undefined) s.goal.target = toNum(p.target)
  if (p.have !== undefined) s.goal.have = toNum(p.have)
  if (p.due !== undefined) s.goal.due = p.due
  return { state: s, undo: current => { const c = clone(current); c.goal = { ...old }; return c } }
}

function applyProfileSet(s, p) {
  const old = {}, oldBase = s.saldoBase, oldAutoSaveAmount = s.autoSave?.amount
  for (const [k] of PROFILE_FIELDS) {
    if (k === 'saldo' || p[k] === undefined) continue
    old[k] = s[k]
    s[k] = k === 'next' ? p[k] : toNum(p[k])
  }
  if (p.set !== undefined && s.autoSave?.enabled) {
    s.autoSave = { ...s.autoSave, amount: toNum(p.set) }
  }
  // saldo yang diatur menjadi saldo dasar baru; transaksi sebelum saat ini tidak ikut dihitung lagi
  if (p.saldo !== undefined) s.saldoBase = { amount: toNum(p.saldo), at: new Date().toISOString() }
  return { state: s, undo: current => { const c = clone(current); Object.assign(c, old); if (p.saldo !== undefined) c.saldoBase = oldBase; if (p.set !== undefined && oldAutoSaveAmount !== undefined && c.autoSave) c.autoSave.amount = oldAutoSaveAmount; return c } }
}
