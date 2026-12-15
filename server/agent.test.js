import test from 'node:test'
import assert from 'node:assert'
import { run, context, OFF } from './agent.js'
import { seed, ago } from '../src/lib/data.js'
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
test('usulan valid diteruskan tanpa mengubah data', async () => {
  const state = seed(), before = JSON.stringify(state); let n = 0
  const args = JSON.stringify({ amt: 15000, type: 'keluar', cat: 'Makan', note: 'kopi', d: ago(0) })
  const out = await run([{ role: 'user', content: 'catat kopi 15 ribu' }], state, async ({ messages }) => {
    if (!n++) return { tool_calls: [{ id: '1', type: 'function', function: { name: 'usul_transaksi', arguments: args } }] }
    // LLM hanya menerima pesan, bukan proposal mentah (id usulan tidak boleh bocor ke LLM)
    const last = JSON.parse(messages.at(-1).content)
    assert.match(last.pesan, /Usulan dicatat/)
    assert.equal(last.proposals, undefined)
    return { content: 'periksa kartu usulan' }
  })
  assert.equal(out.proposals?.length, 1)
  assert.deepEqual({ type: out.proposals[0].type, amt: out.proposals[0].payload.amt }, { type: 'tx.add', amt: 15000 })
  assert.equal(JSON.stringify(state), before)
})
test('usulan tidak valid dikembalikan sebagai error ke LLM', async () => {
  let n = 0
  const state = seed()
  // lolos validasi alat, tapi ditolak check(): kategori patch tidak dikenal
  const args = JSON.stringify({ id: state.tx[0].id, patch: { cat: 'Xyz' } })
  const out = await run([{ role: 'user', content: 'ubah kategori nasi ayam' }], state, async ({ messages }) => {
    if (!n++) return { tool_calls: [{ id: '1', type: 'function', function: { name: 'usul_ubah_transaksi', arguments: args } }] }
    assert.match(messages.at(-1).content, /kategori patch tidak valid/)
    return { content: 'usulan ditolak' }
  })
  assert.equal(out.proposals, undefined)
})
test('usulan ke-4 ditolak (maksimal 3)', async () => {
  const args = JSON.stringify({ amt: 1000, type: 'keluar', cat: 'Makan', d: ago(0) })
  const mk = id => ({ id, type: 'function', function: { name: 'usul_transaksi', arguments: args } })
  let n = 0
  const out = await run([{ role: 'user', content: 'catat empat kali' }], seed(), async ({ messages }) => {
    if (n++ === 0) return { tool_calls: [mk('1')] }
    if (n === 2) return { tool_calls: [mk('2')] }
    if (n === 3) return { tool_calls: [mk('3')] }
    if (n === 4) {
      assert.equal(JSON.parse(messages.at(-1).content).pesan !== undefined, true)
      return { tool_calls: [mk('4')] }
    }
    assert.match(messages.at(-1).content, /maksimal 3 usulan/)
    return { content: 'tiga usulan' }
  })
  assert.equal(out.proposals?.length, 3)
})
test('percakapan screenshot: rekomendasi lalu update', async () => {
  const state = { ...seed(), today: ago(0) }; let n = 0
  const call = { role: 'assistant', tool_calls: [{ id: '1', type: 'function', function: { name: 'rencana_tabungan', arguments: '{}' } }] }
  const out = await run([{ role: 'user', content: 'rekomendasi sisihan agar target tercapai dlm 1 tahun' }, { role: 'assistant', content: 'saran' }, { role: 'user', content: 'update' }], state, async () => n++ ? { content: 'ok' } : call)
  assert.deepEqual(out.proposals.map(p => p.type), ['goal.set', 'profile.set'])
  assert.ok(out.proposals[0].payload.due > ago(-300))
})
