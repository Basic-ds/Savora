import test from 'node:test'
import assert from 'node:assert'
import { run } from './agent.js'
import { seed, ago } from '../src/lib/data.js'

const state = () => ({ ...seed(), today: ago(0) })
const ask = content => [{ role: 'user', content }]

test('jalan bersih: tidak ada jejak', async () => {
  const out = await run(ask('halo'), state(), async () => ({ content: 'Halo!' }))
  assert.equal(out.trace, undefined)
})
test('pemeriksaan ulang topik tercatat', async () => {
  let n = 0
  const out = await run(ask('kok duit cepat habis'), state(), async () => n++ ? { content: 'Ini penjelasannya.' } : { content: 'LUAR_TOPIK' })
  assert.deepEqual(out.trace, ['pemeriksaan ulang topik'])
})
test('koreksi angka tercatat', async () => {
  let n = 0
  const out = await run(ask('kenapa boros'), state(), async () => n++ ? { content: 'Saldomu Rp850.000.' } : { content: 'Saldomu Rp123.456.' })
  assert.deepEqual(out.trace, ['koreksi angka'])
})
test('angka tidak lolos setelah koreksi tercatat', async () => {
  const out = await run(ask('kenapa boros'), state(), async () => ({ content: 'Saldomu Rp123.456.' }))
  assert.deepEqual(out.trace, ['koreksi angka', 'angka tidak lolos setelah koreksi'])
})
test('jawaban diganti ringkasan kode tercatat', async () => {
  let n = 0
  const call = { tool_calls: [{ id: '1', function: { name: 'analisis_keputusan', arguments: '{"jenis":"beli","jumlah":300000}' } }] }
  const out = await run(ask('boleh beli sepatu 300 ribu?'), state(), async () => n++ ? { content: 'Jadi Rp99.999.' } : call)
  assert.deepEqual(out.trace, ['angka diganti ringkasan kode'])
})
test('anggaran panggilan habis tercatat', async () => {
  const loop = { tool_calls: [{ id: 'x', function: { name: 'transaksi', arguments: '{}' } }] }
  const out = await run(ask('tampilkan transaksi'), state(), async () => loop)
  assert.deepEqual(out.trace, ['anggaran panggilan habis'])
})
test('catatan tanpa kartu tercatat', async () => {
  const out = await run(ask('ringkas keuanganku'), state(), async () => ({ content: 'Analisis: ok.\nSaran: Periksa kartunya.' }))
  assert.deepEqual(out.trace, ['catatan tanpa kartu ditambahkan'])
})
test('model cadangan dari penyedia ikut tercatat', async () => {
  const out = await run(ask('halo'), state(), async (_body, event) => (event('model cadangan: gemini-x'), { content: 'Halo!' }))
  assert.deepEqual(out.trace, ['model cadangan: gemini-x'])
})
