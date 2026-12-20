import test from 'node:test'
import assert from 'node:assert'
import { seed, balance, migrate, ago } from './data.js'
import { apply } from './edits.js'
import { record, revert } from './undo.js'

test('saldo awal, tambah dan hapus transaksi', () => {
  const s = seed()
  assert.equal(balance(s), 850000)
  const added = apply(s, { id: '1', type: 'tx.add', payload: { amt: 15000, type: 'keluar', cat: 'Makan', d: ago(0) } }).state
  assert.equal(balance(added), 835000)
  const id = added.tx.at(-1).id
  assert.equal(balance(apply(added, { id: '2', type: 'tx.delete', payload: { id } }).state), 850000)
  assert.equal(balance(apply(added, { id: '3', type: 'tx.edit', payload: { id, patch: { amt: 25000 } } }).state), 825000)
})
test('mengatur saldo membuat saldo dasar baru, dan bisa diurungkan', () => {
  const s = seed(), next = apply(s, { id: '1', type: 'profile.set', payload: { saldo: 1000000 } }).state
  assert.equal(balance(next), 1000000)
  assert.equal(balance(revert(next, JSON.parse(JSON.stringify(record(s, next)))).state), 850000)
})
test('transaksi impor, transaksi lama tanpa waktu, dan yang dihapus tidak mengubah saldo', () => {
  const s = seed()
  s.tx.push({ id: 'a', d: ago(1), amt: 99999, type: 'keluar', cat: 'Makan', note: '', imp: true, at: new Date(Date.now() + 1000).toISOString() })
  s.tx.push({ id: 'b', d: ago(1), amt: 5000, type: 'keluar', cat: 'Makan', note: '', at: new Date(Date.now() + 1000).toISOString(), deleted: true })
  assert.equal(balance(s), 850000)
})
test('data lama dengan saldo langsung dimigrasi', () => {
  const s = migrate({ saldo: 500000, tx: [{ id: 'x', amt: 1000, type: 'keluar', d: ago(0) }] })
  assert.deepEqual([balance(s), s.saldo], [500000, undefined])
})
