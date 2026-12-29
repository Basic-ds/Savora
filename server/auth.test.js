import test from 'node:test'
import assert from 'node:assert'
import { createAuth } from './auth.js'

function fake() {
  let clock = 1_000_000
  const users = [{ id: 'u1', email: 'u1@example.com' }, { id: 'u2', email: 'u2@example.com' }], deleted = []
  const admin = { auth: {
    getUser: async token => ({ data: { user: users.find(u => 't-' + u.id === token) || null }, error: null }),
    admin: {
      deleteUser: async id => (deleted.push(id), { error: null }),
      updateUserById: async (id, attrs) => {
        const u = users.find(x => x.id === id)
        if (u && attrs?.app_metadata) u.app_metadata = { ...u.app_metadata, ...attrs.app_metadata }
        return { error: null }
      },
    },
  } }
  const verifyEmailOtp = async (email, otp) => {
    const owner = users.find(u => u.email === email)
    if (!owner || otp !== '123456') return { data: { user: null }, error: { message: 'invalid' } }
    return { data: { user: owner }, error: null }
  }
  return { admin, verifyEmailOtp, deleted, now: () => clock, advance: ms => (clock += ms) }
}
const req = token => ({ headers: token ? { authorization: 'Bearer ' + token } : {} })

test('requireUser: token valid, palsu, dan kosong', async () => {
  const a = createAuth(fake())
  assert.deepEqual(await a.requireUser(req('t-u1')), { id: 'u1', email: 'u1@example.com' })
  assert.equal(await a.requireUser(req('palsu')), null)
  assert.equal(await a.requireUser(req()), null)
})

test('hapus akun wajib token valid, OTP email valid, dan batas percobaan', async () => {
  const f = fake(), a = createAuth(f)
  assert.equal((await a.deleteAccount(req(), { otp: '123456' })).status, 401)
  assert.equal((await a.deleteAccount(req('palsu'), { otp: '123456' })).status, 401)
  assert.equal((await a.deleteAccount(req('t-u1'), {})).status, 400)
  assert.equal((await a.deleteAccount(req('t-u1'), { otp: '123' })).status, 400)

  for (let i = 0; i < 5; i++) assert.equal((await a.deleteAccount(req('t-u1'), { otp: '999999' })).status, 400)
  assert.equal((await a.deleteAccount(req('t-u1'), { otp: '123456' })).status, 429)

  // Instance serverless baru tetap mewarisi hitungan percobaan salah dari app_metadata.
  const freshInstance = createAuth(f)
  assert.equal((await freshInstance.deleteAccount(req('t-u1'), { otp: '123456' })).status, 429)

  f.advance(10 * 60_000 + 1)
  await a.requireUser(req('t-u1'))
  assert.equal((await a.deleteAccount(req('t-u1'), { otp: '123456' })).status, 200)
  assert.deepEqual(f.deleted, ['u1'])
})

test('hapus akun menolak jika user hasil verifyOtp tidak cocok dengan pemilik token', async () => {
  const f = fake()
  f.verifyEmailOtp = async () => ({ data: { user: { id: 'u2', email: 'u2@example.com' } }, error: null })
  const a = createAuth(f)
  assert.equal((await a.deleteAccount(req('t-u1'), { otp: '123456' })).status, 400)
  assert.deepEqual(f.deleted, [])
})
