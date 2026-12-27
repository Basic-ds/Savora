import test from 'node:test'
import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { seed, status, migrate, ago } from './data.js'
import { check } from './edits.js'
import { TOOLS } from './tools.js'
import { record } from './undo.js'
import { stamp } from './sync.js'

// "Tagihan belum dibayar" dihapus dari Profile; Tagihan hanya kategori pengeluaran biasa
const source = f => readFileSync(new URL(f, import.meta.url), 'utf8')

test('profil tidak lagi punya isian tagihan belum dibayar', () => {
  assert.doesNotMatch(source('../pages/index.jsx'), /Tagihan belum dibayar|name="bills"/)
  assert.equal('bills' in seed(), false)
})
test('batas harian tidak lagi dikurangi cadangan tagihan, juga untuk data lama', () => {
  const s = seed(), base = status(s).limit
  assert.equal(status({ ...s, bills: 999999 }).limit, base)
  assert.equal(base, Math.floor((status(s).free) / status(s).days))
})
test('data lama dimigrasi: bills dibuang', () => {
  const s = migrate({ ...seed(), bills: 150000 })
  assert.equal('bills' in s, false)
})
test('usulan profil tidak bisa mengubah tagihan', () => {
  assert.equal(check(seed(), { id: '1', type: 'profile.set', payload: { bills: 1 } }).ok, false)
  assert.equal('bills' in TOOLS.usul_profil.props, false)
})
test('catatan undo dan sinkron tidak lagi memuat tagihan', () => {
  const s = seed(), next = { ...s, bills: 5, set: 123 }
  assert.deepEqual(record(s, next).fields.map(f => f.key), ['set'])
  assert.deepEqual(Object.keys(stamp(s, next).syncAt), ['profile'])
  assert.equal(JSON.stringify(stamp(s, { ...s, bills: 5 }).syncAt), '{}') // hanya bills yang berubah: bukan perubahan sinkron
})
