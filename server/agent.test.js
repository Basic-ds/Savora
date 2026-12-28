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
test('maksimal 5 langkah', async () => { let n = 0; await run([], seed(), async () => (n++, { tool_calls: [{ id: 'x', function: { name: 'ringkasan', arguments: '{}' } }] })); assert.equal(n, 3) })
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
    if (!n++) return { tool_calls: ['1', '2', '3', '4'].map(mk) }
    assert.match(messages.at(-1).content, /maksimal 3 usulan/) // usulan ke-4 dikembalikan sebagai error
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
test('perintah jelas tanpa AI, yang meragukan ke AI', async () => {
  const { direct, TOOLS } = await import('../src/lib/tools.js')
  const s = seed()
  assert.deepEqual(direct('catat makan 15 ribu', s).proposals[0].payload, { amt: 15000, type: 'keluar', cat: 'Makan & Minum', note: 'makan', d: ago(0) })
  assert.deepEqual(direct('catat kopi 20 ribu', s).proposals[0].payload, { amt: 20000, type: 'keluar', cat: 'Makan & Minum', note: 'kopi', d: ago(0) })
  assert.deepEqual(direct('catat belanja 50 ribu', s).proposals[0].payload, { amt: 50000, type: 'keluar', cat: 'Belanja', note: 'belanja', d: ago(0) })
  assert.deepEqual(direct('catat wifi 150 ribu', s).proposals[0].payload, { amt: 150000, type: 'keluar', cat: 'Tagihan', note: 'wifi', d: ago(0) })
  assert.equal(direct('anggaran makan jadi 700 ribu', s).proposals[0].payload.cat, 'Makan & Minum')
  assert.equal(direct('anggaran belanja jadi 300 ribu', s).proposals[0].payload.cat, 'Belanja')
  assert.equal(direct('anggaran tagihan jadi 250 ribu', s).proposals[0].payload.amt, 250000)
  assert.doesNotMatch(direct('Cukupkah uangku?', s).reply, /undefined|NaN/)
  assert.equal(TOOLS.usul_profil.props.bills, undefined)
  assert.equal(TOOLS.ringkasan.run(s).anggaran.length, 6)
  for (const q of ['catat makan', 'catat makan dan ojek 30 ribu', 'catat sepatu 300 ribu', 'jangan catat makan 15 ribu']) assert.equal(direct(q, s), null, q)
})
test('usulan cukup satu panggilan AI, alat ubah hanya saat perlu', async () => {
  let n = 0, seen
  const call = { tool_calls: [{ id: '1', function: { name: 'usul_anggaran', arguments: '{"cat":"Makan","amt":700000}' } }] }
  const out = await run([{ role: 'user', content: 'naikkan anggaran makan' }], seed(), async () => (n++, call))
  assert.deepEqual([n, out.proposals.length], [1, 1])
  await run([{ role: 'user', content: 'kenapa boros' }], seed(), async ({ tools }) => (seen = tools.length, { content: 'x' }))
  assert.equal(seen, 3) // transaksi, simulasi_beli, analisis_keputusan
})
test('pertanyaan keputusan: satu alat, lalu AI menjelaskan; kartu usulan tidak otomatis', async () => {
  let n = 0
  const call = { tool_calls: [{ id: '1', function: { name: 'analisis_keputusan', arguments: '{"jenis":"tabung","jumlah":300000}' } }] }
  const out = await run([{ role: 'user', content: 'mungkinkah jika menabung 300 ribu/bulan' }], { ...seed(), today: ago(0) }, async ({ messages }) => {
    if (!n++) return call
    assert.match(messages.at(-1).content, /kesimpulan/)
    return { content: 'Analisis: bisa.' }
  })
  assert.deepEqual([n, out.decision.jenis, out.proposals], [2, 'tabung', undefined])
})
test('rencana sudah sesuai: tanpa kartu, tanpa memanggil AI lagi', async () => {
  const state = { ...seed(), today: ago(0) }, call = { tool_calls: [{ id: '1', function: { name: 'rencana_tabungan', arguments: '{}' } }] }
  const ask = q => run([{ role: 'user', content: q }], state, async () => call)
  const first = await ask('set tabungan/bulan agar lunas dlm 15 bulan')
  const applied = { ...state, set: first.proposals.find(p => p.type === 'profile.set').payload.set, goal: { ...state.goal, due: first.proposals.find(p => p.type === 'goal.set').payload.due } }
  let n = 0
  const again = await run([{ role: 'user', content: 'set tabungan/bulan agar lunas dlm 15 bulan' }], applied, async () => (n++, call))
  assert.deepEqual([n, again.proposals, /sudah sesuai/.test(again.reply)], [1, undefined, true])
})
test('AI yang menyebut kartu tanpa usulan diberi catatan', async () => {
  const out = await run([{ role: 'user', content: 'ringkas keuanganku' }], seed(), async () => ({ content: 'Analisis: ok.\nSaran: Periksa kartunya.' }))
  assert.match(out.reply, /Belum ada usulan/)
})
test('tabung: sisa target dikirim sebagai nominal per bulan ditolak', async () => {
  let n = 0
  const bad = { tool_calls: [{ id: '1', function: { name: 'analisis_keputusan', arguments: '{"jenis":"tabung","jumlah":2800000}' } }] }
  const out = await run([{ role: 'user', content: 'tabung agar lunas 6 bulan' }], { ...seed(), today: ago(0) }, async ({ messages }) => {
    if (!n++) return bad
    assert.match(messages.at(-1).content, /isi bulan/)
    return { content: 'ok' }
  })
  assert.equal(out.decision, undefined)
})
test('onProgress mengirim event langkah dan alat', async () => {
  const events = []; let n = 0
  const call = { role: 'assistant', tool_calls: [{ id: '1', type: 'function', function: { name: 'simulasi_beli', arguments: '{"harga":300000}' } }] }
  const out = await run([{ role: 'user', content: 'beli sepatu' }], seed(), async () => n++ ? { content: 'ok' } : call, '', e => events.push(e))
  assert.equal(out.reply, 'ok')
  assert.ok(events.some(e => e.kind === 'step' && /Memahami/.test(e.label)))
  assert.ok(events.some(e => e.kind === 'tool'))
  assert.ok(events.some(e => e.kind === 'step' && /Menyusun/.test(e.label)))
})

