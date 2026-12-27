import test from 'node:test'
import assert from 'node:assert'
import { simulate, resolvePick } from './decide.js'
import { seed, ago } from './data.js'
const t = ago(0)
test('beli', () => {
  const r = simulate(seed(), { jenis: 'beli', jumlah: 300000 }, t)
  assert.deepEqual([r.verdict, r.rows[0]], ['hati-hati', ['Batas harian', 'Rp40.571', 'Rp19.142']])
  assert.equal(simulate(seed(), { jenis: 'beli', jumlah: 50000 }, t).verdict, 'aman')
  assert.equal(simulate(seed(), { jenis: 'beli', jumlah: 600000 }, t).verdict, 'tunda')
})
test('tabung', () => {
  const r = simulate(seed(), { jenis: 'tabung', jumlah: 400000 }, t)
  assert.deepEqual([r.verdict, r.rows[0][2], r.options[0].proposals[0].payload], ['hati-hati', 'Rp19.142', { set: 400000 }])
  assert.match(r.rows[1][2], /\(7 bulan\)/)
  assert.equal(simulate(seed(), { jenis: 'tabung', jumlah: 700000 }, t).verdict, 'tunda')
})

test('lunas dalam N bulan: nominal dihitung kode, ada pilihan maksimal aman', () => {
  const r = simulate(seed(), { jenis: 'tabung', bulan: 6 }, t)
  assert.deepEqual([r.verdict, r.options[0].proposals[0].payload, r.options[1].proposals[0].payload], ['hati-hati', { set: 466667 }, { set: 380000 }])
  assert.match(r.options[0].label, /lunas dalam 6 bulan/)
})

test('pilihan tabungan mengubah sisihan dan tenggat sekaligus, tenggat mengikuti lama menabung', () => {
  const s = seed(), r = simulate(s, { jenis: 'tabung', jumlah: 400000 }, t) // 2.800.000 / 400.000 = 7 bulan
  assert.deepEqual(r.options[0].proposals.map(p => p.type), ['profile.set', 'goal.set'])
  const due = r.options[0].proposals[1].payload.due, now = new Date(t + 'T00:00:00Z')
  assert.match(due, /^\d{4}-\d\d-\d\d$/)
  assert.ok(Number(due.slice(8)) <= Number(s.goal.due.slice(8))) // tanggal hari ikut tenggat lama, dipotong kalau bulannya lebih pendek
  assert.equal((new Date(due).getUTCFullYear() - now.getUTCFullYear()) * 12 + new Date(due).getUTCMonth() - now.getUTCMonth(), 7)
})
test('"Tetap" juga pilihan sungguhan: mengembalikan sisihan dan tenggat lama', () => {
  const s = seed(), keep = simulate(s, { jenis: 'tabung', jumlah: 400000 }, t).options.find(o => o.label.startsWith('Tetap'))
  assert.deepEqual(keep.proposals.map(p => [p.type, p.payload]), [['profile.set', { set: 100000 }], ['goal.set', { due: s.goal.due }]])
})
test('memilih yang sama dengan kondisi sekarang: tidak ada kartu', () => {
  const s = seed(), keep = simulate(s, { jenis: 'tabung', jumlah: 400000 }, t).options.find(o => o.label.startsWith('Tetap'))
  const r = resolvePick(s, keep, () => 'id')
  assert.deepEqual(r.cards, [])
  assert.match(r.message, /sudah sama dengan kondisi sekarang/i)
})
test('memilih yang berbeda: satu kartu per perubahan, dengan sebelum dan sesudah', () => {
  const s = seed(), pick = simulate(s, { jenis: 'tabung', jumlah: 400000 }, t).options[0]
  let n = 0
  const r = resolvePick(s, pick, () => 'id' + ++n)
  assert.deepEqual(r.cards.map(c => [c.id, c.type, c.status]), [['id1', 'profile.set', 'menunggu'], ['id2', 'goal.set', 'menunggu']])
  assert.ok(r.cards.every(c => c.before && c.after))
  assert.equal(r.message, '')
})
test('sebagian sama: hanya yang berubah jadi kartu', () => {
  const s = seed(), pick = simulate(s, { jenis: 'tabung', jumlah: 400000 }, t).options[0]
  const r = resolvePick({ ...s, set: 400000 }, pick, () => 'x')
  assert.deepEqual(r.cards.map(c => c.type), ['goal.set'])
})
