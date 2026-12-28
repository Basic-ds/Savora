// satu-satunya urusan server soal akun: verifikasi token dan hapus akun (butuh kunci service_role).
// Daftar dan masuk langsung ke Supabase Auth dari aplikasi.
export function createAuth({ admin, now = Date.now }) {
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

  return { requireUser, deleteAccount }
}

