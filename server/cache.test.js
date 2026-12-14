import test from 'node:test'
import assert from 'node:assert'
import { cacheKey } from './cache.js'
import { seed } from '../src/lib/data.js'
const q = content => [{ role: 'user', content }]
test('cache', () => {
  const s = seed(), k = cacheKey(q('Kenapa uangku boros?'), s)
  assert.equal(cacheKey(q('kenapa  uangku BOROS'), s), k)
  assert.notEqual(cacheKey(q('Kenapa uangku boros?'), { ...s, saldo: 1 }), k)
  assert.equal(cacheKey(q('kalau yang itu gimana'), s), null)
})
