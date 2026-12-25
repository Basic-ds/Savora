// tanggal ditentukan kode dari kalimat pengguna, bukan tebakan AI
const MONTHS = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember']
const M = MONTHS.join('|')
const iso = d => d.toISOString().slice(0, 10)
const utc = s => new Date(s + 'T00:00:00Z')
const addDays = (s, n) => { const d = utc(s); d.setUTCDate(d.getUTCDate() + n); return iso(d) }
// ganti bulan/tahun, tanggal harinya tetap (dipotong ke akhir bulan kalau perlu)
const withDay = (year, month, day) => iso(new Date(Date.UTC(year, month, Math.min(day, new Date(Date.UTC(year, month + 1, 0)).getUTCDate()))))
const EXPLICIT = new RegExp(`\\d{4}-\\d\\d-\\d\\d|\\btanggal\\s+\\d|\\btgl\\s*\\d|\\b\\d{1,2}\\s+(${M})\\b|\\b\\d{1,2}/\\d{1,2}\\b`, 'i')

// N bulan dari hari ini; tanggal hari ikut tenggat lama (dipotong ke akhir bulan kalau perlu)
export function shiftMonths(today, n, oldDue) {
  const t = utc(today), first = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + n, 1))
  return withDay(first.getUTCFullYear(), first.getUTCMonth(), utc(oldDue).getUTCDate())
}

export function txDate(text, today, guess) {
  const ago = text.match(/(\d+)\s*hari\s*(yang\s*)?(lalu|kemarin)/i)
  if (ago) return addDays(today, -Number(ago[1]))
  if (/\bkemarin lusa\b/i.test(text)) return addDays(today, -2)
  if (/\bkemarin\b/i.test(text)) return addDays(today, -1)
  return EXPLICIT.test(text) && /^\d{4}-\d\d-\d\d$/.test(guess || '') && guess <= today ? guess : today
}

// undefined berarti tenggat jangan diubah
export function goalDue(text, today, oldDue, guess) {
  const valid = d => /^\d{4}-\d\d-\d\d$/.test(d || '') && d > today ? d : undefined
  if (EXPLICIT.test(text)) return valid(guess)
  const t = utc(today), day = utc(oldDue).getUTCDate()
  const span = text.match(/(\d+|\bse|\bsatu\s)\s*(tahun|thn|th|bulan|bln|minggu|mgg|hari|hr)\b(?!\s*(lalu|sekali))/i)
  if (span) {
    const n = Number(span[1]) || 1, unit = span[2].toLowerCase()[0] // t(ahun/hn), b(ulan/ln), m(inggu/gg), h(ari/r)
    if (unit === 'm' || unit === 'h') return addDays(today, n * (unit === 'm' ? 7 : 1))
    return shiftMonths(today, n * (unit === 't' ? 12 : 1), oldDue)
  }
  const named = text.match(new RegExp(`\\b(${M})\\b(\\s+(\\d{4}))?`, 'i'))
  if (named) {
    const month = MONTHS.indexOf(named[1].toLowerCase()), year = Number(named[3]) || t.getUTCFullYear() + (month <= t.getUTCMonth() ? 1 : 0)
    return valid(withDay(year, month, day))
  }
  return /\b(tenggat|deadline|akhir (tahun|bulan)|tahun depan|bulan depan|minggu depan|besok|lusa)\b/i.test(text) ? valid(guess) : undefined
}
