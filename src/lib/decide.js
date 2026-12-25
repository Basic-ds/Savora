import { status, rp } from './data.js'
import { check } from './edits.js'
import { shiftMonths } from './dates.js'
// simulasi keputusan: semua angka, kesimpulan, dan pilihan dihitung kode, bukan AI
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const monthName = (today, n) => { const d = new Date(today + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}` }
const VERDICT = { aman: 'Aman', 'hati-hati': 'Hati-hati', tunda: 'Sebaiknya tunda' }
const roundDown = (n, step) => Math.max(0, Math.floor(n / step) * step)

export function simulate(s, { jenis, jumlah, bulan }, today) {
  const n = status(s), limit = free => Math.max(0, Math.floor(free / n.days))
  const verdictOf = (rest, after) => rest < 0 ? 'tunda' : after < n.limit / 2 ? 'hati-hati' : 'aman'
  if (jenis === 'tabung') {
    const left = Math.max(0, s.goal.target - s.goal.have), pool = n.free + s.set
    // "lunas dalam N bulan": nominal per bulan dihitung kode
    if (bulan) jumlah = Math.ceil(left / bulan)
    const months = m => m > 0 ? Math.ceil(left / m) : null, when = m => months(m) ? `${monthName(today, months(m))} (${months(m)} bulan)` : 'belum ada sisihan'
    const after = limit(pool - jumlah), v = verdictOf(pool - jumlah, after), keep = s.set
    // sisihan terbesar yang masih menyisakan setengah batas harian
    const safe = roundDown(pool - n.limit * n.days / 2, 10000)
    // memilih = mengubah sisihan DAN tenggat (tenggat mengikuti lama menabung)
    const proposalsFor = (m, due) => [{ type: 'profile.set', payload: { set: m } }, ...(due ? [{ type: 'goal.set', payload: { due } }] : [])]
    const pick = (m, label) => ({ label, detail: `batas harian ${rp(limit(pool - m))}, target ${when(m)}`, proposals: proposalsFor(m, months(m) && shiftMonths(today, months(m), s.goal.due)) })
    const options = [pick(jumlah, `Tabung ${rp(jumlah)} per bulan${bulan ? ` (lunas dalam ${bulan} bulan)` : ''}`)]
    if (safe >= 10000 && safe < jumlah) options.push(pick(safe, `Tabung ${rp(safe)} per bulan (maksimal yang aman)`))
    // "Tetap" juga pilihan sungguhan: kembali ke sisihan dan tenggat sekarang, jadi tidak ada kartu kalau memang sudah begitu
    if (keep && keep !== jumlah && keep !== safe) options.push({ label: `Tetap ${rp(keep)} per bulan`, detail: `batas harian ${rp(n.limit)}, target ${when(keep)}`, proposals: proposalsFor(keep, s.goal.due) })
    return { jenis, verdict: v, title: VERDICT[v], rows: [['Batas harian', rp(n.limit), rp(after)], ['Target tercapai', when(keep), when(jumlah)]], options: options.slice(0, 3) }
  }
  // beli (sekali bayar) dan rutin (per bulan) sama-sama mengurangi uang yang bebas dipakai
  const rest = n.free - jumlah, after = limit(rest), v = verdictOf(rest, after)
  const safe = roundDown(n.free - n.limit * n.days / 2, 1000), options = []
  if (safe > 0 && safe < jumlah) options.push({ label: `Pilih yang harganya maksimal ${rp(safe)}`, detail: 'batas harianmu masih di atas setengah', proposal: null })
  if (jenis === 'beli') options.push({ label: `Tunda sampai uang saku berikutnya (${n.days} hari lagi)`, detail: 'batas harian tidak berubah sekarang', proposal: null })
  return { jenis, verdict: v, title: VERDICT[v], rows: [['Batas harian', rp(n.limit), rp(after)], ['Uang bebas dipakai', rp(n.free), rp(rest)]], options }
}

// hasil memilih sebuah pilihan: kartu hanya untuk yang benar-benar berubah dari kondisi sekarang
export function resolvePick(s, option, newId) {
  const cards = []
  for (const p of option.proposals || []) {
    const full = { id: newId(), ...p }, v = check(s, full)
    if (v.ok) cards.push({ ...full, before: v.before, after: v.after, status: 'menunggu' })
    else if (!/tidak ada yang berubah/.test(v.error)) cards.push({ ...full, status: 'batal', error: v.error })
  }
  return { cards, message: cards.length ? '' : 'Sudah sama dengan kondisi sekarang, tidak ada perubahan data.' }
}
