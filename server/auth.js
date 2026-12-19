// daftar, masuk, dan hapus akun. admin = klien service_role, anon = klien kunci anon (keduanya disuntikkan agar bisa dites)
const GENERIC = 'Username/email atau password salah'
const WINDOW = 15 * 60 * 1000
const USERNAME = /^[a-z0-9_]{3,20}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function createAuth({ admin, anon, now = Date.now }) {
  const fails = new Map() // kunci -> waktu gagal; shortcut: di memori, hilang saat server restart
  const recent = key => { const t = (fails.get(key) || []).filter(x => x > now() - WINDOW); fails.set(key, t); return t }
  const fail = key => recent(key).push(now())
  const locked = (id, ip) => recent('id:' + id).length >= 5 || recent('ip:' + ip).length >= 30

  async function register({ username, email, password } = {}) {
    username = String(username || '').trim().toLowerCase(); email = String(email || '').trim().toLowerCase(); password = String(password || '')
    if (!USERNAME.test(username)) return { status: 400, error: 'Username 3-20 karakter: huruf kecil, angka, atau garis bawah.' }
    if (!EMAIL.test(email)) return { status: 400, error: 'Email tidak valid.' }
    if (password.length < 8) return { status: 400, error: 'Password minimal 8 karakter.' }
    const { data: taken } = await admin.from('profiles').select('user_id').eq('username', username).maybeSingle()
    if (taken) return { status: 409, error: 'Username sudah dipakai.' }
    const { data, error } = await anon.auth.signUp({ email, password })
    if (error) return { status: 400, error: 'Pendaftaran gagal. Coba lagi.' }
    // email sudah terdaftar: Supabase mengembalikan pengguna samar tanpa identitas; jawab sama agar email tidak bocor
    if (!data.user?.identities?.length) return { ok: true }
    const { error: profileError } = await admin.from('profiles').insert({ user_id: data.user.id, username })
    if (profileError) {
      await admin.auth.admin.deleteUser(data.user.id) // jangan sisakan akun tanpa username
      return { status: 409, error: 'Username sudah dipakai.' }
    }
    return { ok: true }
  }

  async function login({ identifier, password } = {}, ip = '?') {
    identifier = String(identifier || '').trim().toLowerCase(); password = String(password || '')
    if (locked(identifier, ip)) return { status: 429, error: 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.' }
    const refuse = () => { fail('id:' + identifier); fail('ip:' + ip); return { status: 401, error: GENERIC } }
    if (!identifier || !password) return refuse()
    let email = identifier
    if (!identifier.includes('@')) {
      const { data: profile } = await admin.from('profiles').select('user_id').eq('username', identifier).maybeSingle()
      const found = profile && (await admin.auth.admin.getUserById(profile.user_id)).data?.user?.email
      // akun tidak ada: tetap lakukan percobaan masuk palsu agar waktunya mirip
      if (!found) { await anon.auth.signInWithPassword({ email: 'tidak-ada@example.invalid', password }); return refuse() }
      email = found
    }
    const { data, error } = await anon.auth.signInWithPassword({ email, password })
    if (error || !data?.session) return refuse()
    fails.delete('id:' + identifier)
    return { status: 200, session: data.session }
  }

  const cache = new Map() // token -> {id, until}
  async function requireUser(req) {
    const token = /^Bearer (\S+)$/.exec(req.headers?.authorization || '')?.[1]
    if (!token) return null
    const hit = cache.get(token)
    if (hit && hit.until > now()) return { id: hit.id }
    const { data, error } = await admin.auth.getUser(token)
    if (error || !data?.user) return null
    cache.set(token, { id: data.user.id, until: now() + 60000 })
    return { id: data.user.id }
  }

  async function deleteAccount(req) {
    const user = await requireUser(req)
    if (!user) return { status: 401, error: 'Belum masuk.' }
    const { error } = await admin.auth.admin.deleteUser(user.id) // baris di semua tabel ikut terhapus (on delete cascade)
    if (error) return { status: 500, error: 'Gagal menghapus akun.' }
    for (const [token, v] of cache) if (v.id === user.id) cache.delete(token)
    return { status: 200, ok: true }
  }

  return { register, login, requireUser, deleteAccount }
}
