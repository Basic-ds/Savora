import test from 'node:test'
import assert from 'node:assert'
import { run } from './agent.js'
import { PROMPT_VERSION } from './agent.js'
import { cacheKey } from './cache.js'
import { seed, ago } from '../src/lib/data.js'

const state = () => ({ ...seed(), today: ago(0) })
const ask = content => [{ role: 'user', content }]
const buy = { tool_calls: [{ id: '1', function: { name: 'analisis_keputusan', arguments: '{"jenis":"beli","jumlah":300000}' } }] }

test('angka karangan dengan keputusan: diganti ringkasan dari kode', async () => {
  let n = 0
  const out = await run(ask('boleh beli sepatu 300 ribu?'), state(), async () => n++ ? { content: 'Batas harianmu jadi Rp99.999.' } : buy)
  assert.doesNotMatch(out.reply, /99\.999/)
  assert.match(out.reply, /Rp40\.571.*Rp19\.142/)
})
test('angka karangan tanpa keputusan: dikoreksi sekali, jawaban benar dipakai', async () => {
  let n = 0, seen = ''
  const out = await run(ask('kenapa uangku boros'), state(), async ({ messages }) => n++ ? (seen = messages.at(-1).content, { content: 'Saldomu Rp850.000.' }) : { content: 'Saldomu Rp123.456.' })
  assert.deepEqual([n, out.reply], [2, 'Saldomu Rp850.000.'])
  assert.match(seen, /angka/i)
})
test('masih salah setelah koreksi: jawaban aman, bukan angka karangan', async () => {
  let n = 0
  const out = await run(ask('kenapa uangku boros'), state(), async () => (n++, { content: 'Saldomu Rp123.456.' }))
  assert.equal(n, 2)
  assert.match(out.reply, /belum bisa memastikan angkanya/)
})
test('angka dari data dan dari pesan pengguna lolos tanpa koreksi', async () => {
  let n = 0
  const out = await run(ask('apakah beli 300 ribu aman?'), state(), async () => (n++, { content: 'Saldo Rp850.000, dan harga Rp300.000 yang kamu sebut.' }))
  assert.deepEqual([n, out.reply], [1, 'Saldo Rp850.000, dan harga Rp300.000 yang kamu sebut.'])
})
test('anggaran: maksimal 3 panggilan AI per permintaan', async () => {
  let n = 0
  const loop = { tool_calls: [{ id: 'x', function: { name: 'transaksi', arguments: '{}' } }] }
  const out = await run(ask('tampilkan transaksi'), state(), async () => (n++, loop))
  assert.equal(n, 3)
  assert.match(out.reply, /terlalu banyak langkah/)
})
test('prompt menjelaskan awalan [kartu ...] pada riwayat', async () => {
  let system = ''
  await run(ask('halo'), state(), async ({ messages }) => (system = messages[0].content, { content: 'Halo!' }))
  assert.match(system, /\[kartu/)
})
test('kunci cache berbeda per versi prompt dan per pengguna', () => {
  const data = seed(), key = scope => cacheKey(ask('kenapa uangku boros'), data, scope)
  assert.notEqual(key('v2:a'), key('v1:a'))
  assert.notEqual(key('v1:b'), key('v1:a'))
  assert.equal(key('v1:a'), key('v1:a'))
  assert.match(PROMPT_VERSION, /^[0-9a-f]{8}$/)
})
