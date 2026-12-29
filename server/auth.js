// Satu-satunya urusan server soal akun: verifikasi token & hapus akun terverifikasi OTP email (butuh kunci service_role).
// Daftar, masuk, verifikasi daftar, dan lupa password langsung ke Supabase Auth dari aplikasi.
const MAX_OTP_TRIES = 5
const OTP_WINDOW_MS = 10 * 60_000

export function createAuth({ admin, verifyEmailOtp, now = Date.now }) {
  const cache = new Map() // token -> {id, until}
  const attempts = new Map() // userId -> { count, resetAt }

  async function requireUser(req) {
    const token = /^Bearer (\S+)$/.exec(req.headers?.authorization || '')?.[1]
    if (!token) return null
    const hit = cache.get(token)
    if (hit && hit.until > now()) return { id: hit.id, email: hit.email }
    const { data, error } = await admin.auth.getUser(token)
    if (error || !data?.user) return null
    const user = { id: data.user.id, email: data.user.email || '' }
    cache.set(token, { ...user, until: now() + 60000 })
    return user
  }

  async function deleteAccount(req, body = {}) {
    const token = /^Bearer (\S+)$/.exec(req.headers?.authorization || '')?.[1]
    if (!token) return { status: 401, error: 'Belum masuk.' }
    // Verifikasi token langsung ke Supabase (tanpa cache) sebelum operasi hapus akun.
    const { data: userData, error: userErr } = await admin.auth.getUser(token)
    const user = userData?.user
    if (userErr || !user?.id || !user?.email) return { status: 401, error: 'Belum masuk.' }

    const t = now()
    const active = r => (r && r.resetAt > t ? r : null)
    const m = active(user.app_metadata?.del_otp), mem = active(attempts.get(user.id))
    const rec = m && mem ? (m.count >= mem.count ? m : mem) : (m || mem)
    if (rec && rec.count >= MAX_OTP_TRIES) {
      return { status: 429, error: 'Terlalu banyak percobaan salah. Tunggu beberapa menit sebelum mencoba lagi.' }
    }

    const otp = String(body?.otp || '').replace(/\D/g, '')
    if (!/^\d{6,8}$/.test(otp)) {
      return { status: 400, error: 'Masukkan kode verifikasi email (6–8 digit).' }
    }
    if (!verifyEmailOtp) return { status: 503, error: 'Verifikasi email belum dikonfigurasi di server.' }

    const { data: otpData, error: otpErr } = await verifyEmailOtp(user.email, otp)
    if (otpErr || otpData?.user?.id !== user.id) {
      const next = rec ? { count: rec.count + 1, resetAt: rec.resetAt } : { count: 1, resetAt: t + OTP_WINDOW_MS }
      attempts.set(user.id, next)
      try { await admin.auth.admin?.updateUserById?.(user.id, { app_metadata: { ...(user.app_metadata || {}), del_otp: next } }) } catch {}
      return { status: 400, error: 'Kode verifikasi tidak valid atau sudah kedaluwarsa.' }
    }

    attempts.delete(user.id)
    const { error } = await admin.auth.admin.deleteUser(user.id) // baris di semua tabel ikut terhapus (on delete cascade)
    if (error) return { status: 500, error: 'Gagal menghapus akun.' }
    for (const [tok, v] of cache) if (v.id === user.id) cache.delete(tok)
    return { status: 200, ok: true }
  }

  return { requireUser, deleteAccount }
}
