import test from 'node:test'
import assert from 'node:assert'
import { money, toNum, words, seed, mood, parseCSV, createId } from './data.js'
test('uang', () => { assert.equal(money('25,000'), '25.000'); assert.equal(toNum('1.500'), 1500); assert.equal(words(1500000), '1,5 juta') })
test('savi', () => { const s = seed(); assert.equal(mood(s), 'waspada'); s.saldo = 0; assert.equal(mood(s), 'panik') })
test('csv', () => { assert.equal(parseCSV('2026-01-01,keluar,Makan,5000,x')[0].amt, 5000); assert.equal(parseCSV('a,b')[0], null) })
test('ID transaksi mendukung browser tanpa randomUUID', () => {
  const id = createId({ getRandomValues: bytes => bytes.fill(0) })
  assert.match(id, /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/)
  assert.match(createId({}), /^[\da-z]+-[\da-z]+$/)
})
