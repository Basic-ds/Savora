import test from 'node:test'
import assert from 'node:assert'
import { record, revert } from './undo.js'
import { apply } from './edits.js'
import { stamp } from './sync.js'
import { seed, ago } from './data.js'
test('setiap jenis bisa diurungkan setelah disimpan sebagai JSON', () => {
  const s = seed(), id = s.tx[0].id
  for (const [type, payload] of [['tx.add', { amt: 15000, type: 'keluar', cat: 'Makan & Minum', d: ago(0) }], ['tx.edit', { id, patch: { amt: 25000 } }], ['tx.delete', { id }], ['budget.set', { cat: 'Belanja', amt: 200000 }], ['goal.set', { target: 2000000 }], ['profile.set', { monthly: 1800000, saldo: 5 }]]) {
    const next = apply(s, { type, payload }).state
    const rec = JSON.parse(JSON.stringify(record(s, next)))
    const back = revert(stamp(s, next), rec)
    assert.ok(back.ok, type)
    const { gone: _g, syncAt: _sa, ...clean } = back.state
    assert.deepEqual({ ...clean, tx: clean.tx.map(t => t.id).sort() }, { ...s, tx: s.tx.map(t => t.id).sort() }, type)
    assert.equal(revert(back.state, rec).ok, false, type + ' dua kali')
  }
})
test('data yang sudah diubah lagi tidak ditimpa', () => {
  const s = seed(), next = apply(s, { type: 'goal.set', payload: { target: 2000000 } }).state
  assert.equal(revert({ ...next, goal: { ...next.goal, target: 1 } }, record(s, next)).ok, false)
  const addNext = apply(s, { type: 'tx.add', payload: { amt: 15000, type: 'keluar', cat: 'Makan & Minum', d: ago(0) } }).state
  const rec = record(s, addNext)
  const editedAfter = stamp(s, { ...addNext, tx: addNext.tx.map(t => (t.id === rec.tx[0].id ? { ...t, amt: 99000 } : t)) })
  assert.equal(revert(editedAfter, rec).ok, false)
})
