import test from 'node:test'
import assert from 'node:assert'
import { seed } from './data.js'
import { offline, direct, TOOLS } from './tools.js'

test('alat transaksi menyamarkan data kontak dan hanya membaca data', () => {
  const state = seed()
  state.tx[0].note = 'hubungi 08123456789 test@example.com'
  const before = JSON.stringify(state)
  const transactions = TOOLS.transaksi.run(state)
  assert.match(transactions[0].keterangan, /\[nomor\].*\[email\]/)
  assert.equal(JSON.stringify(state), before)
})

test('chat lokal mensimulasikan harga dalam ribuan', () => {
  const result = TOOLS.simulasi_beli.run(seed(), { harga: 300000 })
  assert.match(offline('Mau beli sepatu 300 ribu', seed()).reply, /Batas harianmu berubah/)
  assert.equal(result.harga, 'Rp300.000')
})

test('jawaban kode mengidentifikasi pertanyaan uang dan pembelian', () => {
  assert.match(direct('mau beli 2 sepatu 300 ribu', seed()).reply, /Analisis:.*\n\nSaran:/s)
  assert.ok(direct('Cukupkah uangku?', seed()))
  assert.equal(direct('kemarin beli kopi 20 ribu, boros gak?', seed()), null)
})
