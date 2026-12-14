import test from 'node:test'
import assert from 'node:assert'
import { run, context, OFF } from './agent.js'
import { seed } from '../src/lib/data.js'
import { direct } from '../src/lib/tools.js'
test('agen memakai alat tanpa mengubah data', async () => {
  const state = seed(), before = JSON.stringify(state); let n = 0
  const call = { role: 'assistant', tool_calls: [{ id: '1', type: 'function', function: { name: 'simulasi_beli', arguments: '{"harga":300000}' } }] }
  const out = await run([{ role: 'user', content: 'beli sepatu' }], state, async ({ messages }) => n++ ? (assert.equal(messages.at(-2), call), { content: 'ok' }) : call)
  assert.deepEqual([out.reply, out.steps.length, JSON.stringify(state)], ['ok', 1, before])
})
test('maksimal 5 langkah', async () => { let n = 0; await run([], seed(), async () => (n++, { tool_calls: [{ id: 'x', function: { name: 'ringkasan', arguments: '{}' } }] })); assert.equal(n, 5) })
test('luar topik ditolak', async () => assert.equal((await run([], seed(), async () => ({ content: 'LUAR_TOPIK' }))).reply, OFF))
test('jawaban kode tanpa LLM', () => {
  assert.match(direct('mau beli 2 sepatu 300 ribu', seed()).reply, /Analisis:.*\n\nSaran:/s)
  assert.ok(direct('Cukupkah uangku?', seed()))
  assert.equal(direct('kemarin beli kopi 20 ribu, boros gak?', seed()), null)
})
test('konteks dan salah tolak', async () => {
  const c = context(Array.from({ length: 12 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'p' + i })))
  assert.deepEqual([c.history.length, c.earlier], [6, ['p0', 'p2', 'p4']])
  let n = 0
  assert.equal((await run([{ role: 'user', content: 'kok duit cepat habis' }], seed(), async () => ({ content: n++ ? 'jawab' : 'LUAR_TOPIK' }))).reply, 'jawab')
})
