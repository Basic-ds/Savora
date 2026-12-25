import test from 'node:test'
import assert from 'node:assert'
import { ACCENT, PROPOSAL_ACCENT, SCREENS } from './accent.js'

test('setiap kartu dalam satu layar punya warna berbeda', () => {
  for (const [screen, keys] of Object.entries(SCREENS)) {
    const colors = keys.map(k => ACCENT[k])
    assert.ok(colors.every(Boolean), `${screen}: ada kunci tanpa warna`)
    assert.equal(new Set(colors).size, colors.length, `${screen}: ada warna kembar`)
  }
})
test('semua warna berupa hex yang valid', () => {
  for (const c of [...Object.values(ACCENT), ...Object.values(PROPOSAL_ACCENT)]) assert.match(c, /^#[0-9A-F]{6}$/i)
})
test('setiap jenis usulan punya warna sendiri', () => {
  const types = ['tx.add', 'tx.edit', 'tx.delete', 'budget.set', 'goal.set', 'profile.set']
  assert.deepEqual(Object.keys(PROPOSAL_ACCENT).sort(), [...types].sort())
  assert.equal(new Set(Object.values(PROPOSAL_ACCENT)).size, types.length)
})
