import test from 'node:test'
import assert from 'node:assert'
import { txDate, goalDue } from './dates.js'
const T = '2026-12-15', due = '2027-05-29'
test('tenggat', () => {
  assert.equal(goalDue('update target tabungan jadi 2 juta', T, due, '2025-12-31'), undefined)
  assert.equal(goalDue('sisihkan 150 ribu per bulan', T, due, '2027-01-01'), undefined)
  assert.equal(goalDue('target tercapai dlm 1 tahun', T, due, 'x'), '2027-12-29')
  assert.equal(goalDue('target tabungan agar lunas dlm 1 thn', T, due), '2027-12-29')
  assert.equal(goalDue('lunas 6 bln lagi', T, due), '2027-06-29')
  assert.equal(goalDue('tenggatnya juni 2027', T, due), '2027-06-29')
  assert.equal(goalDue('tenggat 31 desember', T, due, '2025-12-31'), undefined)
})
test('tanggal transaksi', () => {
  assert.equal(txDate('catat makan 15 ribu', T, '2025-01-01'), T)
  assert.equal(txDate('kemarin ojek 10 ribu', T), '2026-12-14')
  assert.equal(txDate('3 hari lalu beli buku', T), '2026-12-12')
  assert.equal(txDate('tanggal 10 makan', T, '2026-12-10'), '2026-12-10')
})
