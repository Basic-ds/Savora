import { ago, ACTIVITY_CATS, activityCat, effectiveBudgetAlloc, status, mood, rp, balance } from './data.js'
import { normalizeAutoSave, autoSaveTargetDate } from './autosave.js'
import { txDate, goalDue } from './dates.js'
import { simulate } from './decide.js'
// alat BACA saja; semua angka dihitung di sini, bukan oleh LLM
// keterangan transaksi adalah data pengguna (bisa dari CSV): buang karakter kontrol, samarkan nomor, potong 60 karakter
const mask = t => String(t).replace(/\S+@\S+/g, '[email]').replace(/\d[\d\s-]{7,}/g, '[nomor]')
const dayCtx = (s, ctx) => ({ text: ctx?.text || '', today: ctx?.today || s.today || ago(0) })
const newId = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `prop_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`)
const safeNote = t => mask(String(t || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 60).trim()
const normCat = c => c === 'Makan' ? 'Makan & Minum' : c === 'Kuliah' ? 'Tagihan' : (ACTIVITY_CATS.includes(c) ? c : null)
const txDisplayCat = c => c === 'Kuliah' ? 'Tagihan' : activityCat(c)
export const TOOLS = {
  ringkasan: { label: 'Mengecek saldo dan anggaran', description: 'Ringkasan keuangan.', props: {},
    run: s => {
      const n = status(s), alloc = effectiveBudgetAlloc(s), cfg = normalizeAutoSave(s)
      const catSpent = c => s.tx.filter(t => !t.deleted && !t.autoSave && t.type === 'keluar' && txDisplayCat(t.cat) === c && t.d > ago(30) && t.d <= ago(0)).reduce((a, t) => a + t.amt, 0)
      return {
        saldo: rp(balance(s)), batas_harian: rp(n.limit), terpakai_hari_ini: rp(n.spent), sisa_hari: n.days, kekurangan: rp(n.short), kondisi: mood(s),
        anggaran: ACTIVITY_CATS.map(c => ({ kategori: c, terpakai: rp(catSpent(c)), batas: rp(alloc[c]) })),
        target: { nama: s.goal.name, terkumpul: rp(s.goal.have), total: rp(s.goal.target) },
        sisihan_otomatis: { aktif: cfg.enabled, nominal: rp(cfg.amount || s.set || 0), potong_batas_harian: s.deductSet !== false, batas_tanggal: autoSaveTargetDate(s, cfg), saat_kurang: cfg.onShortage },
      }
    } },
  transaksi: { label: 'Membaca riwayat transaksi', description: '20 transaksi terbaru beserta id; saring kategori atau cari kata.', props: { kategori: { type: 'string', enum: ACTIVITY_CATS }, cari: { type: 'string' } },
    run: (s, { kategori, cari } = {}) => {
      const q = String(cari || '').toLowerCase(), want = kategori ? normCat(kategori) : null
      return [...s.tx].filter(t => !t.deleted && (!want || txDisplayCat(t.cat) === want) && (!q || `${t.note} ${t.cat} ${txDisplayCat(t.cat)}`.toLowerCase().includes(q))).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 20).map(t => ({ id: t.id, tanggal: t.d, jenis: t.type, kategori: txDisplayCat(t.cat), nominal: rp(t.amt), keterangan: safeNote(t.note) }))
    } },
  simulasi_beli: { label: 'Mensimulasikan pembelian', description: 'Dampak pembelian ke batas harian.', props: { harga: { type: 'integer', minimum: 1 } },
    run: (s, { harga }) => { const n = status(s); if (!(harga > 0)) return { error: 'harga tidak valid' }
      return { harga: rp(harga), batas_sebelum: rp(n.limit), batas_sesudah: rp(Math.max(0, Math.floor((n.free - harga) / n.days))), kurang: rp(Math.max(0, harga - n.free)), sisa_hari: n.days } } },
  // Alat usul: TIDAK mengubah data. Hanya membuat Proposal yang dikembalikan ke browser;
  // perubahan diterapkan di browser setelah pengguna menekan Setujui.
  usul_transaksi: { label: 'Mengusulkan transaksi baru', description: 'Usul catat transaksi. Nominal tak disebut: tanyakan.', props: { amt: { type: 'integer', minimum: 1 }, type: { type: 'string', enum: ['masuk', 'keluar'] }, cat: { type: 'string', enum: ACTIVITY_CATS }, note: { type: 'string' }, d: { type: 'string' } },
    run: (s, { amt, type, cat, note, d: guess } = {}, ctx) => {
      const { text, today } = dayCtx(s, ctx), d = txDate(text, today, guess), normalizedCat = normCat(cat)
      if (!amt || amt <= 0) return { error: 'amount wajib positif; tanyakan nominal ke pengguna' }
      if (!['masuk', 'keluar'].includes(type)) return { error: 'type harus "masuk" atau "keluar"' }
      if (!normalizedCat) return { error: 'category tidak valid' }
      return {
        proposals: [{ id: newId(), type: 'tx.add', payload: { amt, type, cat: normalizedCat, note: safeNote(note), d } }],
        pesan: `Usulan dicatat: ${rp(amt)} ${type} ${normalizedCat}${note ? ` "${safeNote(note)}"` : ''} tanggal ${d}.`
      }
    } },
  usul_ubah_transaksi: { label: 'Mengusulkan perubahan transaksi', description: 'Usul ubah satu transaksi (id dari alat transaksi). patch: amt/type/cat/note/d.', props: { id: { type: 'string' }, patch: { type: 'object' } },
    run: (s, { id, patch } = {}, ctx) => {
      if (patch?.note !== undefined) patch = { ...patch, note: safeNote(patch.note) }
      if (patch?.d !== undefined) {
        const { text, today } = dayCtx(s, ctx), d = txDate(text, today, patch.d)
        patch = { ...patch, d }
        if (d === today && !/hari ini|tadi|sekarang/i.test(text)) delete patch.d
      }
      if (!id) return { error: 'id wajib ada (ambil dari alat transaksi)' }
      if (!patch || !Object.keys(patch).length) return { error: 'patch wajib ada' }
      const tx = s.tx.find(t => t.id === id)
      if (!tx) return { error: 'transaksi dengan id itu tidak ditemukan' }
      return {
        proposals: [{ id: newId(), type: 'tx.edit', payload: { id, patch } }],
        pesan: `Usulan diubah: ${rp(tx.amt)} ${tx.cat} "${tx.note}".`
      }
    } },
  usul_hapus_transaksi: { label: 'Mengusulkan penghapusan transaksi', description: 'Usul hapus satu transaksi (id dari alat transaksi).', props: { id: { type: 'string' } },
    run: (s, { id } = {}) => {
      if (!id) return { error: 'id wajib ada (ambil dari alat transaksi)' }
      const tx = s.tx.find(t => t.id === id)
      if (!tx) return { error: 'transaksi dengan id itu tidak ditemukan' }
      return {
        proposals: [{ id: newId(), type: 'tx.delete', payload: { id } }],
        pesan: `Usulan dihapus: ${rp(tx.amt)} ${tx.cat} "${tx.note}".`
      }
    } },
  usul_anggaran: { label: 'Mengusulkan anggaran baru', description: 'Usul anggaran kategori.', props: { cat: { type: 'string', enum: ACTIVITY_CATS }, amt: { type: 'integer', minimum: 0 } },
    run: (s, { cat, amt } = {}) => {
      const normalizedCat = normCat(cat)
      if (!normalizedCat) return { error: 'category tidak valid' }
      if (amt === undefined || amt === null || amt < 0) return { error: 'amount wajib >= 0' }
      return {
        proposals: [{ id: newId(), type: 'budget.set', payload: { cat: normalizedCat, amt } }],
        pesan: `Usulan anggaran ${normalizedCat} menjadi ${rp(amt)}.`
      }
    } },
  usul_target: { label: 'Mengusulkan target tabungan', description: 'Usul ubah target tabungan. due: YYYY-MM-DD.', props: { name: { type: 'string' }, target: { type: 'integer', minimum: 0 }, have: { type: 'integer', minimum: 0 }, due: { type: 'string' } },
    run: (s, { name, target, have, due: guess } = {}, ctx) => {
      const { text, today } = dayCtx(s, ctx), due = goalDue(text, today, s.goal.due, guess)
      if (target === undefined && have === undefined && name === undefined && due === undefined) return { error: 'tidak ada field yang diubah' }
      if (target !== undefined && target < 0) return { error: 'target harus >= 0' }
      if (have !== undefined && have < 0) return { error: 'have harus >= 0' }
      const payload = {}
      if (name !== undefined) payload.name = name
      if (target !== undefined) payload.target = target
      if (have !== undefined) payload.have = have
      if (due !== undefined) payload.due = due
      return {
        proposals: [{ id: newId(), type: 'goal.set', payload }],
        pesan: 'Usulan target tabungan.'
      }
    } },
  analisis_keputusan: { label: 'Menganalisis dampak keputusan', description: 'Pertanyaan keputusan ("mungkinkah", "boleh", "kalau aku..."): beli sekali bayar, tabung per bulan, atau pengeluaran rutin per bulan. Dampak dan pilihan dihitung alat.', props: { jenis: { type: 'string', enum: ['beli', 'tabung', 'rutin'] }, jumlah: { type: 'integer', minimum: 1, description: 'rupiah; untuk tabung = nominal PER BULAN, bukan sisa target' }, bulan: { type: 'integer', minimum: 1, description: 'khusus tabung: target lunas dalam N bulan (jumlah dikosongkan)' } },
    run: (s, { jenis, jumlah, bulan } = {}, ctx) => {
      if (!['beli', 'tabung', 'rutin'].includes(jenis) || !(jumlah > 0 || (jenis === 'tabung' && bulan > 0))) return { error: 'jenis dan jumlah wajib' }
      const left = s.goal.target - s.goal.have
      if (jenis === 'tabung' && !bulan && jumlah >= left) return { error: 'jumlah tabung per bulan tidak boleh sebesar sisa target; kalau maksudnya lunas dalam N bulan, isi bulan' }
      const decision = simulate(s, { jenis, jumlah, bulan: jenis === 'tabung' ? bulan : undefined }, dayCtx(s, ctx).today)
      return { decision, instruksi: 'Tulis 2-3 kalimat sesuai kesimpulan, kaitkan dengan data pengguna, sebut pilihan paling cocok. Jangan ulang angka tabel atau mengubah kesimpulan.' }
    } },
  rencana_tabungan: { label: 'Menghitung rencana tabungan', description: 'Permintaan "agar target lunas/tercapai dalam X waktu" atau rekomendasi sisihan: hitung dan buat usulan.', props: {},
    run: (s, _, ctx) => {
      const { text, today } = dayCtx(s, ctx), due = goalDue(text, today, s.goal.due) || s.goal.due
      const days = Math.round((new Date(due) - new Date(today)) / 864e5), left = s.goal.target - s.goal.have
      if (left <= 0) return { pesan: 'Target sudah tercapai.' }
      if (!(days > 0)) return { error: 'tenggat sudah lewat, tanyakan tenggat baru' }
      const monthly = Math.ceil(left / Math.max(1, Math.round(days / 30.44))), n = status(s)
      const proposals = []
      if (due !== s.goal.due) proposals.push({ id: newId(), type: 'goal.set', payload: { due } })
      if (monthly !== s.set) proposals.push({ id: newId(), type: 'profile.set', payload: { set: monthly } })
      const pesan = `Sisa ${rp(left)}. Sisihkan ${rp(monthly)} per bulan atau ${rp(Math.ceil(left / Math.max(1, Math.ceil(days / 7))))} per minggu sampai ${due}. Batas harian dari ${rp(n.limit)} menjadi ${rp(Math.max(0, Math.floor((n.free + s.set - monthly) / n.days)))}.`
      // tidak ada yang berubah: jawaban final dari kode, supaya AI tidak menyebut kartu yang tidak ada
      return proposals.length ? { proposals, pesan } : { final: true, pesan: `Sisa ${rp(left)}. Pengaturanmu sudah sesuai: sisihan ${rp(s.set)} per bulan dan tenggat ${due}, jadi tidak ada yang perlu diubah.` }
    } },
  usul_profil: { label: 'Mengusulkan perubahan pengaturan keuangan', description: 'Usul ubah pengaturan keuangan (di menu Budget). next: YYYY-MM-DD.', props: { monthly: { type: 'integer', minimum: 0 }, saldo: { type: 'integer', minimum: 0 }, set: { type: 'integer', minimum: 0 }, next: { type: 'string' } },
    run: (s, { monthly, saldo, set: setVal, next } = {}) => {
      const payload = {}
      if (monthly !== undefined) { if (monthly < 0) return { error: 'monthly harus >= 0' }; payload.monthly = monthly }
      if (saldo !== undefined) { if (saldo < 0) return { error: 'saldo harus >= 0' }; payload.saldo = saldo }
      if (setVal !== undefined) { if (setVal < 0) return { error: 'set harus >= 0' }; payload.set = setVal }
      if (next !== undefined) payload.next = next
      if (!Object.keys(payload).length) return { error: 'tidak ada field yang diubah' }
      return {
        proposals: [{ id: newId(), type: 'profile.set', payload }],
        pesan: 'Usulan pengaturan keuangan diubah.'
      }
    } }
}
// tombol aksi dipilih kode, tanpa token
export function actions(s) {
  const a = []
  if (['panik', 'waspada'].includes(mood(s))) a.push({ label: 'Cek budget', tab: 'Budget' })
  if (!s.tx.length) a.push({ label: 'Catat transaksi', tab: 'Activity' })
  if (s.goal.have < s.goal.target) a.push({ label: 'Atur tabungan', tab: 'Budget', view: 'savings' })
  return a.slice(0, 2)
}
const format = (analisis, saran) => `Analisis: ${analisis}\n\nSaran: ${saran}`
const priceOf = text => Math.max(0, ...[...text.matchAll(/(\d[\d.]*(?:,\d+)?)\s*(juta|jt|ribu|rb)?/gi)].map(m => Math.round(Number(m[1].replace(/\./g, '').replace(',', '.')) * (/^(juta|jt)$/i.test(m[2]) ? 1e6 : m[2] ? 1e3 : 1))))
// perintah yang jelas dibuatkan kartu oleh kode; yang meragukan tetap ke AI
const AMOUNT = '(?:rp ?)?(\\d[\\d.]*(?:,\\d+)?) ?(juta|jt|ribu|rb)?'
const WORDS = [
  ['Makan & Minum', /^(makan|makan siang|makan malam|sarapan|jajan|minum|kopi|teh|boba|snack|warteg|kantin)$/],
  ['Transport', /^(transport|ojek|gojek|grab|bensin|parkir|krl|mrt|angkot|kereta|bus|tol|transjakarta|tj)$/],
  ['Belanja', /^(belanja|shopee|tokped|tokopedia|skincare|minimarket|indomaret|alfamart|sabun|kebutuhan)$/],
  ['Tagihan', /^(tagihan|listrik|air|wifi|internet|kuota|pulsa|kos|kost|sewa|langganan|spotify|netflix|ukt|kuliah|buku|fotokopi|print)$/],
  ['Hiburan', /^(hiburan|nonton|bioskop|game|konser|karaoke|liburan|jalan)$/],
  ['Lainnya', /^lainnya$/],
]
const BUDGET_ALIAS = { 'makan & minum': 'Makan & Minum', makan: 'Makan & Minum', minum: 'Makan & Minum', transport: 'Transport', belanja: 'Belanja', tagihan: 'Tagihan', kuliah: 'Tagihan', hiburan: 'Hiburan', lainnya: 'Lainnya' }
function command(q, s) {
  const card = (type, payload, what) => ({ steps: [], reply: format(what, 'Periksa kartunya, lalu tekan Setujui atau Tolak.'), proposals: [{ id: newId(), type, payload }] })
  let m = q.match(new RegExp(`^(?:atur |ubah |ganti )?anggaran (makan\\s*&\\s*minum|makan|minum|transport|belanja|tagihan|kuliah|hiburan|lainnya) (?:jadi|menjadi|ke) ${AMOUNT}$`, 'i'))
  if (m) {
    const amt = priceOf(`${m[2]} ${m[3] || ''}`), cat = BUDGET_ALIAS[m[1].toLowerCase().replace(/\s+/g, ' ')]
    return cat && amt >= 1000 ? card('budget.set', { cat, amt }, `Anggaran ${cat} diusulkan menjadi ${rp(amt)}.`) : null
  }
  m = q.match(new RegExp(`^(?:tolong )?catat (pengeluaran |pemasukan )?(.+?) ${AMOUNT}( kemarin| hari ini| tadi)?$`, 'i'))
  if (!m) return null
  const label = m[2].toLowerCase(), amt = priceOf(`${m[3]} ${m[4] || ''}`), income = /pemasukan/i.test(m[1] || '') || /^(uang saku|gaji)$/.test(label)
  const cat = income ? 'Lainnya' : WORDS.find(([, re]) => re.test(label))?.[0]
  if (!cat || amt < 1000) return null
  const { today } = dayCtx(s), type = income ? 'masuk' : 'keluar', note = safeNote(m[2])
  return card('tx.add', { amt, type, cat, note, d: txDate(q, today) }, `${income ? 'Pemasukan' : 'Pengeluaran'} ${rp(amt)} (${note}) siap dicatat.`)
}
// dijawab kode tanpa LLM: "cukupkah uangku?" dan "mau beli X harga Y"; selain itu null
export function direct(text, s) {
  const q = text.trim(), price = priceOf(q), n = status(s), cmd = command(q, s)
  if (cmd) return cmd
  if (/^(aku |saya )?(mau|ingin|pengen|boleh)\b.*\bbeli\b/i.test(q) && price) {
    const decision = simulate(s, { jenis: 'beli', jumlah: price }, dayCtx(s).today), [limitRow] = decision.rows
    return { steps: [TOOLS.analisis_keputusan.label], decision, reply: format(`Batas harianmu berubah dari ${limitRow[1]} menjadi ${limitRow[2]} selama ${n.days} hari.`,
      decision.verdict === 'tunda' ? `Tunda dulu, uangmu kurang ${rp(price - n.free)}.` : decision.verdict === 'hati-hati' ? 'Pertimbangkan pilihan di bawah sebelum membeli.' : 'Masih aman, asal belanja harianmu mengikuti batas baru.') }
  }
  if (/^cukupkah uangku\??$/i.test(q)) return { steps: [TOOLS.ringkasan.label], reply: format(`Saldo ${rp(balance(s))}, batas harian ${rp(n.limit)} untuk ${n.days} hari, hari ini terpakai ${rp(n.spent)}.`,
    n.short ? `Kamu kurang ${rp(n.short)}. Tunda belanja yang bukan kebutuhan.` : n.spent > n.limit ? 'Hari ini sudah lewat batas. Kurangi belanja besok.' : 'Cukup, kalau belanja harian tetap di bawah batas.') }
  return null
}
// cadangan saat LLM tidak bisa dipakai
export const offline = (text, s) => direct(text, s) || direct('Cukupkah uangku?', s)
