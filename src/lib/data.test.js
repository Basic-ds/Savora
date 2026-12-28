import test from 'node:test'
import assert from 'node:assert'
import { money, toNum, words, seed, mood, parseCSV } from './data.js'
test('uang', () => { assert.equal(money('25,000'), '25.000'); assert.equal(toNum('1.500'), 1500); assert.equal(words(1500000), '1,5 juta') })
test('savi', () => { const s = seed(); assert.equal(mood(s), 'waspada'); s.saldoBase.amount = 0; assert.equal(mood(s), 'panik') })
test('csv', () => { assert.equal(parseCSV('2026-01-01,keluar,Makan,5000,x')[0].amt, 5000); assert.equal(parseCSV('a,b')[0], null) })

test('nama tampilan maksimal 20 karakter', async () => {
  const { cleanName, migrate } = await import('./data.js')
  assert.equal(cleanName('  Sari   Dewi  '), 'Sari Dewi')
  assert.equal(cleanName('a'.repeat(30)).length, 20)
  assert.equal(cleanName('   '), 'Guest')
  assert.equal(seed().name, 'Guest')
  assert.equal(migrate({ ...seed(), name: 'Mahasiswa' }).name, 'Guest')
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

test('data lama membuang tagihan belum dibayar tanpa mengubah batas harian', async () => {
  const { migrate, status, balance } = await import('./data.js')
  const s = seed()
  assert.equal('bills' in s, false)
  const migrated = migrate({ ...s, bills: 250000 })
  assert.equal('bills' in migrated, false)
  const n = status({ ...s, bills: 250000 })
  assert.equal(n.free, balance(s) + n.spent - s.goal.have - s.set)
})

test('dailyMood mengikuti persentase pemakaian batas harian', async () => {
  const { dailyMood, ago } = await import('./data.js')
  const make = (spent, limitTarget = 100000, days = 1, extra = {}) => ({
    name: 'Test',
    monthly: 1500000,
    saldoBase: { amount: limitTarget * days, at: '2026-01-01T00:00:00.000Z' },
    next: ago(-days),
    set: 0,
    goal: { name: 'Target', target: 1000000, have: 0, due: ago(-30) },
    budget: {},
    tx: spent > 0 ? [{ id: '1', d: ago(0), amt: spent, cat: 'Makan', type: 'keluar', at: '2026-01-02T00:00:00.000Z' }] : [],
    ...extra,
  })
  assert.equal(dailyMood(make(0)).mood, 'tercapai')
  assert.equal(dailyMood(make(49000)).mood, 'tercapai')
  assert.equal(dailyMood(make(50000)).mood, 'senang')
  assert.equal(dailyMood(make(79000)).mood, 'senang')
  assert.equal(dailyMood(make(80000)).mood, 'waspada')
  assert.equal(dailyMood(make(100000)).mood, 'waspada')
  assert.equal(dailyMood(make(101000)).mood, 'panik')
  assert.equal(dailyMood(make(0, 0)).mood, 'senang')
  assert.equal(dailyMood(make(10000, 0)).mood, 'panik')
  assert.equal(dailyMood(make(0, 100000, 0)).late, true)
  assert.equal(dailyMood(make(0, 100000, 0)).mood, 'waspada')
})
