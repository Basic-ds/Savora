import test from 'node:test'
import assert from 'node:assert'
import { simulate } from './decide.js'
import { seed, ago } from './data.js'
const t = ago(0)
test('beli', () => {
  const r = simulate(seed(), { jenis: 'beli', jumlah: 300000 }, t)
  assert.deepEqual([r.verdict, r.rows[0]], ['hati-hati', ['Batas harian', 'Rp29.857', 'Rp8.428']])
  assert.equal(simulate(seed(), { jenis: 'beli', jumlah: 50000 }, t).verdict, 'aman')
  assert.equal(simulate(seed(), { jenis: 'beli', jumlah: 500000 }, t).verdict, 'tunda')
})
test('tabung', () => {
  const r = simulate(seed(), { jenis: 'tabung', jumlah: 400000 }, t)
  assert.deepEqual([r.verdict, r.rows[0][2], r.options[0].proposal.payload], ['hati-hati', 'Rp8.428', { set: 400000 }])
  assert.match(r.rows[1][2], /\(7 bulan\)/)
  assert.equal(simulate(seed(), { jenis: 'tabung', jumlah: 600000 }, t).verdict, 'tunda')
})

test('lunas dalam N bulan: nominal dihitung kode, ada pilihan maksimal aman', () => {
  const r = simulate(seed(), { jenis: 'tabung', bulan: 6 }, t)
  assert.deepEqual([r.verdict, r.options[0].proposal.payload, r.options[1].proposal.payload], ['hati-hati', { set: 466667 }, { set: 300000 }])
  assert.match(r.options[0].label, /lunas dalam 6 bulan/)
})
