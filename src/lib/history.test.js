import test from 'node:test'
import assert from 'node:assert'
import { toHistory } from './history.js'

test('status kartu ikut ke riwayat yang dikirim ke AI', () => {
  const chat = [
    { role: 'user', content: 'target lunas 1 thn' },
    { role: 'assistant', content: 'Analisis: ok', proposals: [{ type: 'goal.set', status: 'disetujui' }, { type: 'profile.set', status: 'ditolak' }] },
    { role: 'user', content: 'update' },
  ]
  const h = toHistory(chat)
  assert.deepEqual(h.map(m => m.role), ['user', 'assistant', 'user'])
  assert.match(h[1].content, /^\[kartu target tabungan: disetujui; profil: ditolak\] Analisis: ok$/)
  assert.deepEqual([h[0].content, h[2].content], ['target lunas 1 thn', 'update'])
})
test('pesan tanpa kartu tidak berubah, dan field lain tidak ikut terkirim', () => {
  const [m] = toHistory([{ role: 'assistant', content: 'halo', steps: ['x'], decision: {} }])
  assert.deepEqual(m, { role: 'assistant', content: 'halo' })
})
