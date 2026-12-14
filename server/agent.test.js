import test from 'node:test'
import assert from 'node:assert'
import { run, OFF } from './agent.js'
import { seed } from '../src/lib/data.js'
import { offline } from '../src/lib/tools.js'

test('agen memakai alat tanpa mengubah data', async () => {
  const state = seed()
  const before = JSON.stringify(state)
  let count = 0
  const toolCall = { role: 'assistant', tool_calls: [{ id: '1', type: 'function', function: { name: 'simulasi_beli', arguments: '{"harga":300000}' } }] }
  const result = await run([{ role: 'user', content: 'beli sepatu' }], state, async ({ messages }) => {
    count++
    if (count === 1) return toolCall
    assert.equal(messages.at(-2), toolCall)
    return { content: 'ok' }
  })
  assert.deepEqual([result.reply, result.steps.length, JSON.stringify(state)], ['ok', 1, before])
})

test('agen membatasi maksimal lima langkah alat', async () => {
  let count = 0
  await run([], seed(), async () => {
    count++
    return { tool_calls: [{ id: 'x', function: { name: 'ringkasan', arguments: '{}' } }] }
  })
  assert.equal(count, 5)
})

test('jawaban lokal memahami harga pembelian', () => {
  assert.match(offline('mau beli sepatu 300 ribu', seed()).reply, /300\.000/)
})

test('agen menolak pertanyaan di luar topik', async () => {
  const result = await run([], seed(), async () => ({ content: 'LUAR_TOPIK' }))
  assert.equal(result.reply, OFF)
  assert.match(result.reply, /^Maaf,/)
})
