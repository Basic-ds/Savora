import test from 'node:test'
import assert from 'node:assert'
import { stamp, merge, adopt, isDirty } from './sync.js'
import { seed } from './data.js'
import { pull, push } from './cloud.js'

const T1 = '2026-01-01T00:00:01.000Z', T2 = '2026-01-01T00:00:02.000Z', T3 = '2026-01-01T00:00:03.000Z'
const mk = (id, extra = {}) => ({ id, d: '2026-01-01', amt: 1000, type: 'keluar', cat: 'Makan', note: id, ...extra })
const base = (tx = [], extra = {}) => ({ ...seed(), tx, gone: {}, syncAt: {}, ...extra })
const row = (t, at, deleted = false) => ({ id: t.id, data: t, deleted, updated_at: at })

test('stamp: baru, ubah, hapus, dan urungkan', () => {
  const a = mk('a'), prev = base([a])
  const added = stamp(prev, { ...prev, tx: [a, mk('b')] }, T1)
  assert.deepEqual([added.tx[0].updatedAt, added.tx[1].updatedAt], [undefined, T1])
  const removed = stamp(added, { ...added, tx: [added.tx[1]] }, T2)
  assert.deepEqual(removed.gone, { a: T2 })
  assert.deepEqual(stamp(removed, { ...removed, tx: [...removed.tx, a] }, T3).gone, {})
  assert.equal(stamp(prev, { ...prev, budget: { ...prev.budget, Makan: 1 } }, T1).syncAt.budget, T1)
})
test('dua perangkat mencatat transaksi berbeda: keduanya ada, tanpa duplikat', () => {
  const a = mk('a', { updatedAt: T1 }), b = mk('b', { updatedAt: T2 })
  const r = merge(base([a]), { tx: [row(b, T2)], state: null })
  assert.deepEqual(r.state.tx.map(t => t.id).sort(), ['a', 'b'])
  assert.deepEqual(r.pushTx.map(x => x.id), ['a'])
  const again = merge(r.state, { tx: [row(b, T2), row(a, T1)], state: null })
  assert.deepEqual([again.pushTx.length, again.state.tx.length], [0, 2])
})
test('penghapusan menyebar, tapi perubahan yang lebih baru mengalahkan penghapusan lama', () => {
  const a = mk('a', { updatedAt: T1 })
  assert.equal(merge(base([a]), { tx: [row(a, T2, true)], state: null }).state.tx.length, 0)
  const del = merge(base([], { gone: { a: T3 } }), { tx: [row(a, T2)], state: null })
  assert.deepEqual([del.state.tx.length, del.pushTx[0].deleted], [0, true])
  assert.equal(merge(base([], { gone: { a: T1 } }), { tx: [row(a, T2)], state: null }).state.tx.length, 1)
})
test('pengaturan: yang terbaru menang per kelompok', () => {
  const remote = { tx: [], state: { data: { budget: { v: { budget: { Makan: 1 } }, at: T2 } } } }
  const r = merge(base([], { syncAt: { budget: T1, goal: T1 } }), remote)
  assert.deepEqual([r.state.budget, r.pushState], [{ Makan: 1 }, true]) // anggaran dari server, target dari perangkat ini
  assert.equal(merge(base([], { syncAt: { budget: T3 } }), remote).state.budget.Makan, 600000)
})
test('pilihan pertama kali login', () => {
  const remoteTx = mk('r', { updatedAt: T1 }), remote = { tx: [row(remoteTx, T1)], state: null }
  const local = base([mk('l')])
  assert.deepEqual(adopt(local, remote, 'account').state.tx.map(t => t.id), ['r'])
  const device = adopt(local, remote, 'device', T3)
  assert.deepEqual([device.state.tx.map(t => t.id), device.pushTx.filter(x => x.deleted).map(x => x.id)], [['l'], ['r']])
  assert.equal(isDirty(local), false)
})
test('cloud: baris dikirim dengan user_id dan RLS menentukan yang terbaca', async () => {
  const sent = {}
  const client = { from: name => ({ upsert: async rows => (sent[name] = rows, { error: null }), select: () => ({ maybeSingle: async () => ({ data: null }), then: r => r({ data: [], error: null }) }) }) }
  await push(client, 'u1', { state: base([], { syncAt: { goal: T1 } }), pushTx: [row(mk('a'), T1)], pushState: true })
  assert.deepEqual([sent.transactions[0].user_id, Object.keys(sent.user_state.data)], ['u1', ['goal']])
  assert.deepEqual(await pull(client), { tx: [], state: null })
})
test('data contoh memakai UUID tetap sehingga tidak menduplikasi transaksi saat sinkron', () => {
  const a = seed(), b = seed()
  assert.deepEqual(a.tx.map(t => t.id), b.tx.map(t => t.id))
  for (const t of a.tx) assert.match(t.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  const remote = { tx: b.tx.map(t => row(t, T1)), state: null }
  assert.equal(merge(a, remote).state.tx.length, a.tx.length)
  assert.deepEqual(adopt(a, { tx: [], state: { data: {} } }, 'account').state.tx, [])
})

