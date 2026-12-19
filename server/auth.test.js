import test from 'node:test'
import assert from 'node:assert'
import { createAuth } from './auth.js'

// Supabase tiruan di memori, hanya fungsi yang dipakai auth.js
function fake() {
  const users = [], profiles = [], deleted = []
  let n = 0, failProfile = false
  const admin = {
    from: () => ({
      select: () => ({ eq: (_, v) => ({ maybeSingle: async () => ({ data: profiles.find(p => p.username === v) || null }) }) }),
      insert: async row => failProfile ? { error: { message: 'x' } } : (profiles.push(row), { error: null }),
    }),
    auth: {
      admin: { getUserById: async id => ({ data: { user: users.find(u => u.id === id) } }), deleteUser: async id => (deleted.push(id), { error: null }) },
      getUser: async token => ({ data: { user: users.find(u => 't-' + u.id === token) || null }, error: null }),
    },
  }
  const anon = { auth: {
    signUp: async ({ email, password }) => {
      if (users.some(u => u.email === email)) return { data: { user: { id: 'samar', identities: [] } }, error: null }
      const u = { id: 'u' + ++n, email, password }; users.push(u)
      return { data: { user: { id: u.id, identities: [{}] } }, error: null }
    },
    signInWithPassword: async ({ email, password }) => {
      const u = users.find(x => x.email === email && x.password === password)
      return u ? { data: { session: { access_token: 't-' + u.id } }, error: null } : { data: {}, error: { message: 'x' } }
    },
  } }
  return { admin, anon, users, profiles, deleted, breakProfile: () => { failProfile = true } }
}
const input = (o = {}) => ({ username: 'budi_01', email: 'Budi@Mail.com', password: 'rahasia123', ...o })

test('daftar: validasi', async () => {
  const a = createAuth(fake())
  for (const bad of [{ username: 'AB' }, { username: 'budi!' }, { email: 'bukan-email' }, { password: 'pendek' }]) assert.equal((await a.register(input(bad))).status, 400)
})
test('daftar: membuat profil, username kembar ditolak', async () => {
  const f = fake(), a = createAuth(f)
  assert.deepEqual(await a.register(input()), { ok: true })
  assert.deepEqual(f.profiles.map(p => p.username), ['budi_01'])
  assert.equal((await a.register(input({ email: 'lain@mail.com' }))).status, 409)
})
test('daftar: email sudah terdaftar dijawab sama, tanpa profil baru', async () => {
  const f = fake(), a = createAuth(f)
  await a.register(input())
  assert.deepEqual(await a.register(input({ username: 'orang_lain' })), { ok: true })
  assert.equal(f.profiles.length, 1)
})
test('daftar: gagal membuat profil menghapus akunnya kembali', async () => {
  const f = fake(), a = createAuth(f)
  f.breakProfile()
  assert.equal((await a.register(input())).status, 409)
  assert.deepEqual(f.deleted, ['u1'])
})
test('masuk dengan username atau email, hasil sama', async () => {
  const a = createAuth(fake())
  await a.register(input())
  for (const identifier of ['budi_01', 'BUDI@mail.com']) assert.equal((await a.login({ identifier, password: 'rahasia123' })).session.access_token, 't-u1')
})
test('gagal masuk: akun tidak ada dan password salah tidak bisa dibedakan', async () => {
  const a = createAuth(fake())
  await a.register(input())
  const [x, y, z] = await Promise.all([a.login({ identifier: 'budi_01', password: 'salah-salah' }), a.login({ identifier: 'tidak_ada', password: 'rahasia123' }), a.login({ identifier: 'x@y.com', password: 'rahasia123' })])
  assert.deepEqual([y, z], [x, x])
  assert.equal(x.status, 401)
})
test('percobaan gagal ke-6 dikunci, berhasil benar membuka lagi setelah 15 menit', async () => {
  let t = 0
  const a = createAuth({ ...fake(), now: () => t })
  await a.register(input())
  for (let i = 0; i < 5; i++) assert.equal((await a.login({ identifier: 'budi_01', password: 'salah-salah' })).status, 401)
  assert.equal((await a.login({ identifier: 'budi_01', password: 'rahasia123' })).status, 429)
  t = 16 * 60 * 1000
  assert.equal((await a.login({ identifier: 'budi_01', password: 'rahasia123' })).status, 200)
})
test('hapus akun wajib token valid', async () => {
  const f = fake(), a = createAuth(f)
  await a.register(input())
  assert.equal((await a.deleteAccount({ headers: {} })).status, 401)
  assert.equal((await a.deleteAccount({ headers: { authorization: 'Bearer palsu' } })).status, 401)
  assert.equal((await a.deleteAccount({ headers: { authorization: 'Bearer t-u1' } })).status, 200)
  assert.deepEqual(f.deleted, ['u1'])
})
