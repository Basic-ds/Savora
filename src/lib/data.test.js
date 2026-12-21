import test from 'node:test'
import assert from 'node:assert'
import { money, toNum, words, seed, mood, parseCSV } from './data.js'
test('uang', () => { assert.equal(money('25,000'), '25.000'); assert.equal(toNum('1.500'), 1500); assert.equal(words(1500000), '1,5 juta') })
test('savi', () => { const s = seed(); assert.equal(mood(s), 'waspada'); s.saldoBase.amount = 0; assert.equal(mood(s), 'panik') })
test('csv', () => { assert.equal(parseCSV('2026-01-01,keluar,Makan,5000,x')[0].amt, 5000); assert.equal(parseCSV('a,b')[0], null) })

test('nama tampilan maksimal 20 karakter', async () => {
  const { cleanName } = await import('./data.js')
  assert.equal(cleanName('  Sari   Dewi  '), 'Sari Dewi')
  assert.equal(cleanName('a'.repeat(30)).length, 20)
  assert.equal(cleanName('   '), 'Mahasiswa')
})
test('label periode untuk judul Home', async () => {
  const { period } = await import('./data.js')
  assert.equal(period('2026-12-19'), 'Desember 2026')
  assert.equal(period('2027-01-01'), 'Januari 2027')
})
