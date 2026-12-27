// mesin sinkron: fungsi murni, tanpa jaringan. Jaringan ada di cloud.js
const EPOCH = new Date(0).toISOString()
const GROUPS = { profile: ['name', 'monthly', 'next', 'set', 'deductSet', 'deductBudget', 'autoSave'], budget: ['budget', 'budgetAlloc'], goal: ['goal'], saldoBase: ['saldoBase'] }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const pick = (s, keys) => Object.fromEntries(keys.map(k => [k, s[k]]))
const strip = ({ updatedAt, ...rest }) => rest

// dipanggil setiap perubahan dari pengguna: memberi cap waktu pada yang berubah, mencatat yang dihapus
export function stamp(prev, next, now = new Date().toISOString()) {
  const old = new Map(prev.tx.map(t => [t.id, t]))
  const gone = { ...(next.gone || {}) }, syncAt = { ...(next.syncAt || {}) }
  const tx = next.tx.map(t => { const o = old.get(t.id); return o && same(strip(o), strip(t)) ? t : { ...t, updatedAt: now } })
  for (const t of prev.tx) if (!next.tx.some(x => x.id === t.id)) gone[t.id] = now
  for (const t of tx) delete gone[t.id] // dikembalikan lewat Urungkan: bukan lagi terhapus
  for (const [g, keys] of Object.entries(GROUPS)) if (!same(pick(prev, keys), pick(next, keys))) syncAt[g] = now
  return { ...next, tx, gone, syncAt }
}

export const isDirty = s => Object.keys(s.syncAt || {}).length > 0 || Object.keys(s.gone || {}).length > 0 || s.tx.some(t => t.updatedAt)
export const hasData = remote => remote.tx.some(r => !r.deleted) || !!remote.state

// remote = { tx: [{id, data, deleted, updated_at}], state: { data } | null }
// hasil: { state, pushTx, pushState }. Transaksi digabung per id (yang terbaru menang); pengaturan per kelompok.
export function merge(local, remote) {
  let tx = [...local.tx]
  const gone = { ...(local.gone || {}) }, syncAt = { ...(local.syncAt || {}) }, pushTx = [], seen = new Set()
  const live = new Map(tx.map(t => [t.id, t]))
  const upsert = (id, t) => { tx = live.has(id) ? tx.map(x => x.id === id ? t : x) : [...tx, t]; live.set(id, t) }
  for (const r of remote.tx) {
    seen.add(r.id)
    const t = live.get(r.id), g = gone[r.id], mine = t ? t.updatedAt || '' : g
    if (mine === undefined || r.updated_at > mine) { // yang jauh lebih baru, atau belum ada di perangkat ini
      if (r.deleted) { tx = tx.filter(x => x.id !== r.id); live.delete(r.id); gone[r.id] = r.updated_at }
      else { delete gone[r.id]; upsert(r.id, { ...r.data, updatedAt: r.updated_at }) }
    } else if (mine > r.updated_at) {
      pushTx.push(t ? { id: t.id, data: t, deleted: false, updated_at: mine } : { id: r.id, data: {}, deleted: true, updated_at: g })
    }
  }
  for (const t of tx) if (!seen.has(t.id)) pushTx.push({ id: t.id, data: t, deleted: false, updated_at: t.updatedAt || EPOCH })
  for (const [id, at] of Object.entries(gone)) if (!seen.has(id)) pushTx.push({ id, data: {}, deleted: true, updated_at: at })

  const state = { ...local, tx, gone, syncAt }
  const remoteGroups = remote.state?.data || {}
  let pushState = false
  for (const g of Object.keys(GROUPS)) {
    const r = remoteGroups[g], mine = syncAt[g] || ''
    if (r && r.at > mine) { Object.assign(state, r.v); syncAt[g] = r.at }
    else if (mine && (!r || mine > r.at)) pushState = true
  }
  return { state, pushTx, pushState }
}

export const stateRows = s => Object.fromEntries(Object.entries(GROUPS).filter(([g]) => s.syncAt?.[g]).map(([g, keys]) => [g, { v: pick(s, keys), at: s.syncAt[g] }]))

// pilihan saat pertama login: data akun, atau data perangkat ini menggantikan akun
export function adopt(local, remote, mode, now = new Date().toISOString()) {
  if (mode === 'account') return merge({ ...local, tx: [], gone: {}, syncAt: {} }, remote)
  const syncAt = Object.fromEntries(Object.keys(GROUPS).map(g => [g, now])), gone = { ...(local.gone || {}) }
  for (const r of remote.tx) if (!r.deleted && !local.tx.some(t => t.id === r.id)) gone[r.id] = now
  return merge({ ...local, tx: local.tx.map(t => ({ ...t, updatedAt: now })), gone, syncAt }, remote)
}
