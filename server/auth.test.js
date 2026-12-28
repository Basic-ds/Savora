import test from 'node:test'
import assert from 'node:assert'
import { createAuth } from './auth.js'

function fake() {
  const users = [{ id: 'u1' }], deleted = []
  const admin = { auth: {
    getUser: async token => ({ data: { user: users.find(u => 't-' + u.id === token) || null }, error: null }),
    admin: { deleteUser: async id => (deleted.push(id), { error: null }) },
  } }
  return { admin, deleted }
}
const req = token => ({ headers: token ? { authorization: 'Bearer ' + token } : {} })

test('requireUser: token valid, palsu, dan kosong', async () => {
  const a = createAuth(fake())
  assert.deepEqual(await a.requireUser(req('t-u1')), { id: 'u1' })
  assert.equal(await a.requireUser(req('palsu')), null)
  assert.equal(await a.requireUser(req()), null)
})
test('hapus akun wajib token valid, dan token lama tidak berlaku lagi', async () => {
  const f = fake(), a = createAuth(f)
  assert.equal((await a.deleteAccount(req())).status, 401)
  assert.equal((await a.deleteAccount(req('palsu'))).status, 401)
  await a.requireUser(req('t-u1'))
  assert.equal((await a.deleteAccount(req('t-u1'))).status, 200)
  assert.deepEqual(f.deleted, ['u1'])
})

