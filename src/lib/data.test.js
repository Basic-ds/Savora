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

test('jam dan menit transaksi', async () => {
  const { hhmm, txTime } = await import('./data.js')
  assert.equal(hhmm(new Date(2026, 0, 1, 7, 5)), '07:05')
  assert.equal(txTime({ time: '14:30', at: new Date(2026, 0, 1, 8, 0).toISOString() }), '14:30')
  assert.equal(txTime({ at: new Date(2026, 0, 1, 9, 7).toISOString() }), '09:07')
  assert.equal(txTime({ d: '2026-01-01' }), '')
})

test('keterangan maksimal 20 karakter', async () => {
  const { cleanText } = await import('./data.js')
  assert.equal(cleanText('  Kopi   susu  '), 'Kopi susu')
  assert.equal(cleanText('a'.repeat(30)).length, 20)
  assert.equal(cleanText('   '), '')
})

test('ID transaksi punya fallback saat randomUUID tidak tersedia', async () => {
  const { newId } = await import('./data.js')
  const id = newId({ getRandomValues: bytes => bytes.fill(0) })
  assert.match(id, /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-8[\da-f]{3}-[\da-f]{12}$/)
})
