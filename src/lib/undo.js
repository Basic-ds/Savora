// catatan undo berupa data biasa, supaya ikut tersimpan bersama chat
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const stripTx = t => (t ? (({ updatedAt, ...rest }) => rest)(t) : null)
const GROUPS = {
  budget: s => s.budget,
  alloc: s => ({ budgetAlloc: s.budgetAlloc }),
  goal: s => s.goal,
  top: s => ({ monthly: s.monthly, set: s.set, next: s.next }),
  base: s => ({ saldoBase: s.saldoBase }),
}

export function record(prev, next) {
  const ids = new Set([...prev.tx, ...next.tx].map(t => t.id))
  const tx = [...ids].map(id => ({ id, old: prev.tx.find(t => t.id === id) || null, now: next.tx.find(t => t.id === id) || null })).filter(c => !same(c.old, c.now))
  const fields = Object.entries(GROUPS).flatMap(([group, get]) => Object.keys(get(next)).filter(key => !same(get(prev)[key], get(next)[key])).map(key => ({ group, key, old: get(prev)[key], now: get(next)[key] })))
  return { tx, fields }
}

// ditolak kalau data yang sama sudah diubah lagi setelah persetujuan
export function revert(current, r) {
  const s = JSON.parse(JSON.stringify(current))
  const target = group => group === 'top' || group === 'base' || group === 'alloc' ? s : s[group]
  const changed = r.tx.some(c => !same(stripTx(s.tx.find(t => t.id === c.id) || null), stripTx(c.now))) ||
    r.fields.some(f => !same(target(f.group)[f.key], f.now))
  if (changed) return { ok: false }
  for (const c of r.tx) {
    s.tx = s.tx.filter(t => t.id !== c.id)
    if (c.old) s.tx.push(c.old)
  }
  for (const f of r.fields) {
    if (f.old === undefined) delete target(f.group)[f.key]
    else target(f.group)[f.key] = f.old
  }
  return { ok: true, state: s }
}
