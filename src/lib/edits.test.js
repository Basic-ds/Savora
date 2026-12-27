import test from 'node:test'
import assert from 'node:assert'
import { seed, ago, balance } from './data.js'
import { check, apply } from './edits.js'

test('check tx.add valid - should pass basic validation', () => {
  const s = seed()
  const p = { id: '1', type: 'tx.add', payload: { amt: 15000, type: 'keluar', cat: 'Makan', note: 'kantin', d: ago(0) } }
  const r = check(s, p)
  assert.equal(r.ok, true)
})

test('check tx.add invalid amount negative', () => {
  const s = seed()
  const p = { id: '1', type: 'tx.add', payload: { amt: -5, type: 'keluar', cat: 'Makan', note: 'test', d: ago(0) } }
  const r = check(s, p)
  assert.equal(r.ok, false)
})

test('check tx.add invalid type', () => {
  const s = seed()
  const p = { id: '1', type: 'tx.add', payload: { amt: 15000, type: 'invalid', cat: 'Makan', note: 'test', d: ago(0) } }
  const r = check(s, p)
  assert.equal(r.ok, false)
})

test('check tx.delete valid existing id', () => {
  const s = seed()
  // id transaksi seed adalah UUID acak; pakai id yang benar-benar ada
  const id = s.tx[0].id
  const p = { id: 'del-1', type: 'tx.delete', payload: { id } }
  const r = check(s, p)
  assert.equal(r.ok, true)
})

test('check tx.delete invalid id not found', () => {
  const s = seed()
  const p = { id: '3', type: 'tx.delete', payload: { id: 'tidak-ada' } }
  const r = check(s, p)
  assert.equal(r.ok, false)
})

test('check budget.set valid', () => {
  const s = seed()
  const p = { id: '1', type: 'budget.set', payload: { cat: 'Makan', amt: 700000 } }
  const r = check(s, p)
  assert.equal(r.ok, true)
})

test('check budget.set invalid category', () => {
  const s = seed()
  const p = { id: '1', type: 'budget.set', payload: { cat: 'Invalid', amt: 700000 } }
  const r = check(s, p)
  assert.equal(r.ok, false)
})

test('apply tx.add changes saldo correctly', () => {
  const s = seed()
  const p = { id: '1', type: 'tx.add', payload: { amt: 15000, type: 'keluar', cat: 'Makan', note: 'kantin', d: ago(0) } }
  const r = apply(s, p)
  // 850000 - 15000 = 835000
  assert.equal(balance(r.state), 835000)
})

test('apply tx.add undo restores saldo', () => {
  const s = seed()
  const p = { id: '1', type: 'tx.add', payload: { amt: 15000, type: 'keluar', cat: 'Makan', note: 'kantin', d: ago(0) } }
  const r = apply(s, p)
  // undo should restore to 850000
  assert.equal(balance(r.undo(r.state)), 850000)
})

test('check tx.delete invalid id for delete', () => {
  const s = seed()
  const p = { id: '3', type: 'tx.delete', payload: { id: 'tidak-ada' } }
  const r = check(s, p)
  assert.equal(r.ok, false)
})

test('check reset invalid type', () => {
  const s = seed()
  const p = { id: '3', type: 'reset', payload: {} }
  const r = check(s, p)
  assert.equal(r.ok, false)
})

test('usulan tanpa perubahan ditolak, tidak jadi kartu kosong', async () => {
  const { seed } = await import('./data.js'), s = seed()
  assert.equal(check(s, { id: '1', type: 'goal.set', payload: { name: s.goal.name, target: s.goal.target, have: s.goal.have } }).ok, false)
  assert.equal(check(s, { id: '2', type: 'goal.set', payload: { target: 2000000 } }).ok, true)
})

test('kategori baru, sinkron budgetAlloc, waktu transaksi, dan penolakan bills di profil', () => {
  const s = seed()
  const added = apply(s, { id: 'a1', type: 'tx.add', payload: { amt: 30000, type: 'keluar', cat: 'Belanja', note: 'sabun', d: ago(0) } }).state
  const lastTx = added.tx.at(-1)
  assert.equal(lastTx.cat, 'Belanja')
  assert.match(lastTx.time, /^\d{2}:\d{2}$/)

  const bRes = apply(s, { id: 'b1', type: 'budget.set', payload: { cat: 'Tagihan', amt: 250000 } })
  assert.equal(bRes.state.budgetAlloc.Tagihan, 250000)
  assert.equal(bRes.state.budget.Kuliah, 250000)
  assert.equal(bRes.undo(bRes.state).budgetAlloc, undefined)
  assert.equal(bRes.undo(bRes.state).budget.Kuliah, 150000)

  assert.equal(check(s, { id: 'p1', type: 'profile.set', payload: { bills: 100000 } }).ok, false)
  assert.equal(check(s, { id: 'p2', type: 'profile.set', payload: { monthly: 1700000 } }).ok, true)
})

test('mengubah sisihan juga memperbarui nominal sisihan otomatis yang aktif dan undo mengembalikan keduanya', () => {
  const s = { ...seed(), autoSave: { enabled: true, amount: 100000, dateMode: 'next' } }
  const result = apply(s, { id: 'p1', type: 'profile.set', payload: { set: 300000 } })

  assert.equal(result.state.set, 300000)
  assert.equal(result.state.autoSave.amount, 300000)
  const restored = result.undo(result.state)
  assert.equal(restored.set, 100000)
  assert.equal(restored.autoSave.amount, 100000)
})
