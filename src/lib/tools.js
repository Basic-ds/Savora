import { ago, CATS, total, status, mood, rp } from './data.js'
import { txDate, goalDue } from './dates.js'
// alat BACA saja; semua angka dihitung di sini, bukan oleh LLM
const mask = t => String(t).replace(/\S+@\S+/g, '[email]').replace(/\d[\d\s-]{7,}/g, '[nomor]')
const dayCtx = (s, ctx) => ({ text: ctx?.text || '', today: ctx?.today || s.today || ago(0) })
const newId = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `prop_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`)
export const TOOLS = {
  ringkasan: { label: 'Mengecek saldo dan anggaran', description: 'Saldo, batas belanja harian, sisa hari, anggaran per kategori (30 hari), target tabungan.', props: {},
    run: s => { const n = status(s); return { saldo: rp(s.saldo), batas_harian: rp(n.limit), terpakai_hari_ini: rp(n.spent), sisa_hari: n.days, kekurangan: rp(n.short), kondisi: mood(s),
      anggaran: CATS.map(c => ({ kategori: c, terpakai: rp(total(s, 'keluar', 30, c)), batas: rp(s.budget[c]) })), target: { nama: s.goal.name, terkumpul: rp(s.goal.have), total: rp(s.goal.target) } } } },
  transaksi: { label: 'Membaca riwayat transaksi', description: '20 transaksi terbaru, bisa disaring per kategori dan dicari kata kunci di keterangan (mis. "kopi"). Id disertakan supaya transaksi bisa dirujuk untuk diubah/dihapus.', props: { kategori: { type: 'string', enum: CATS }, cari: { type: 'string' } },
    run: (s, { kategori, cari } = {}) => {
      const q = String(cari || '').toLowerCase()
      return [...s.tx].filter(t => (!kategori || t.cat === kategori) && (!q || `${t.note} ${t.cat}`.toLowerCase().includes(q))).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 20).map(t => ({ id: t.id, tanggal: t.d, jenis: t.type, kategori: t.cat, nominal: rp(t.amt), keterangan: mask(t.note) }))
    } },
  simulasi_beli: { label: 'Mensimulasikan pembelian', description: 'Dampak pembelian terhadap batas harian.', props: { harga: { type: 'integer', minimum: 1 } },
    run: (s, { harga }) => { const n = status(s); if (!(harga > 0)) return { error: 'harga tidak valid' }
      return { harga: rp(harga), batas_sebelum: rp(n.limit), batas_sesudah: rp(Math.max(0, Math.floor((n.free - harga) / n.days))), kurang: rp(Math.max(0, harga - n.free)), sisa_hari: n.days } } },
  // Alat usul: TIDAK mengubah data. Hanya membuat Proposal yang dikembalikan ke browser;
  // perubahan diterapkan di browser setelah pengguna menekan Setujui.
  usul_transaksi: { label: 'Mengusulkan transaksi baru', description: 'Usulkan mencatat transaksi baru (tx.add). Wajib ada nominal, jenis masuk/keluar, kategori, dan tanggal (YYYY-MM-DD; hari ini bila "tadi/sekarang"). Kalau nominal tidak disebut pengguna, JANGAN pakai alat ini — tanyakan nominalnya.', props: { amt: { type: 'integer', minimum: 1 }, type: { type: 'string', enum: ['masuk', 'keluar'] }, cat: { type: 'string', enum: CATS }, note: { type: 'string' }, d: { type: 'string' } },
    run: (s, { amt, type, cat, note, d: guess } = {}, ctx) => {
      const { text, today } = dayCtx(s, ctx), d = txDate(text, today, guess)
      if (!amt || amt <= 0) return { error: 'amount wajib positif; tanyakan nominal ke pengguna' }
      if (!['masuk', 'keluar'].includes(type)) return { error: 'type harus "masuk" atau "keluar"' }
      if (!CATS.includes(cat)) return { error: 'category tidak valid' }
      return {
        proposals: [{ id: newId(), type: 'tx.add', payload: { amt, type, cat, note: String(note || ''), d } }],
        pesan: `Usulan dicatat: ${rp(amt)} ${type} ${cat}${note ? ` "${note}"` : ''} tanggal ${d}.`
      }
    } },
  usul_ubah_transaksi: { label: 'Mengusulkan perubahan transaksi', description: 'Usulkan mengubah SATU transaksi (tx.edit) berdasarkan id dari alat "transaksi". patch bisa berisi amt/type/cat/note/d. Kalau ada lebih dari satu transaksi yang cocok, tanyakan dulu mana yang dimaksud.', props: { id: { type: 'string' }, patch: { type: 'object' } },
    run: (s, { id, patch } = {}, ctx) => {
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
  usul_hapus_transaksi: { label: 'Mengusulkan penghapusan transaksi', description: 'Usulkan menghapus SATU transaksi (tx.delete) berdasarkan id dari alat "transaksi". Tidak ada hapus massal/reset. Kalau lebih dari satu yang cocok, tanyakan dulu mana yang dimaksud.', props: { id: { type: 'string' } },
    run: (s, { id } = {}) => {
      if (!id) return { error: 'id wajib ada (ambil dari alat transaksi)' }
      const tx = s.tx.find(t => t.id === id)
      if (!tx) return { error: 'transaksi dengan id itu tidak ditemukan' }
      return {
        proposals: [{ id: newId(), type: 'tx.delete', payload: { id } }],
        pesan: `Usulan dihapus: ${rp(tx.amt)} ${tx.cat} "${tx.note}".`
      }
    } },
  usul_anggaran: { label: 'Mengusulkan anggaran baru', description: 'Usulkan mengatur anggaran satu kategori (budget.set).', props: { cat: { type: 'string', enum: CATS }, amt: { type: 'integer', minimum: 0 } },
    run: (s, { cat, amt } = {}) => {
      if (!CATS.includes(cat)) return { error: 'category tidak valid' }
      if (amt === undefined || amt === null || amt < 0) return { error: 'amount wajib >= 0' }
      return {
        proposals: [{ id: newId(), type: 'budget.set', payload: { cat, amt } }],
        pesan: `Usulan anggaran ${cat} menjadi ${rp(amt)}.`
      }
    } },
  usul_target: { label: 'Mengusulkan target tabungan', description: 'Usulkan mengubah target tabungan (goal.set): nama, nominal target, yang sudah terkumpul, tenggat (YYYY-MM-DD).', props: { name: { type: 'string' }, target: { type: 'integer', minimum: 0 }, have: { type: 'integer', minimum: 0 }, due: { type: 'string' } },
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
  rencana_tabungan: { label: 'Menghitung rencana tabungan', description: 'Untuk permintaan rekomendasi sisihan agar target tercapai dalam waktu tertentu. Menghitung sisihan dan dampaknya, sekaligus membuat kartu usulan. Jangan hitung sendiri.', props: {},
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
      return proposals.length ? { proposals, pesan } : { pesan }
    } },
  usul_profil: { label: 'Mengusulkan perubahan profil', description: 'Usulkan mengubah profil (profile.set): uang bulanan, saldo, tagihan, sisihan, tanggal uang saku berikutnya (YYYY-MM-DD).', props: { monthly: { type: 'integer', minimum: 0 }, saldo: { type: 'integer', minimum: 0 }, bills: { type: 'integer', minimum: 0 }, set: { type: 'integer', minimum: 0 }, next: { type: 'string' } },
    run: (s, { monthly, saldo, bills, set: setVal, next } = {}) => {
      const payload = {}
      if (monthly !== undefined) { if (monthly < 0) return { error: 'monthly harus >= 0' }; payload.monthly = monthly }
      if (saldo !== undefined) { if (saldo < 0) return { error: 'saldo harus >= 0' }; payload.saldo = saldo }
      if (bills !== undefined) { if (bills < 0) return { error: 'bills harus >= 0' }; payload.bills = bills }
      if (setVal !== undefined) { if (setVal < 0) return { error: 'set harus >= 0' }; payload.set = setVal }
      if (next !== undefined) payload.next = next
      if (!Object.keys(payload).length) return { error: 'tidak ada field yang diubah' }
      return {
        proposals: [{ id: newId(), type: 'profile.set', payload }],
        pesan: 'Usulan profil diubah.'
      }
    } }
}
// tombol aksi dipilih kode, tanpa token
export function actions(s) {
  const a = []
  if (['panik', 'waspada'].includes(mood(s))) a.push({ label: 'Cek budget', tab: 'Budget' })
  if (!s.tx.length) a.push({ label: 'Catat transaksi', tab: 'Activity' })
  if (s.goal.have < s.goal.target) a.push({ label: 'Atur tabungan', tab: 'Savings' })
  return a.slice(0, 2)
}
const format = (analisis, saran) => `Analisis: ${analisis}\n\nSaran: ${saran}`
const priceOf = text => Math.max(0, ...[...text.matchAll(/(\d[\d.]*(?:,\d+)?)\s*(juta|jt|ribu|rb)?/gi)].map(m => Math.round(Number(m[1].replace(/\./g, '').replace(',', '.')) * (/^(juta|jt)$/i.test(m[2]) ? 1e6 : m[2] ? 1e3 : 1))))
// dijawab kode tanpa LLM: "cukupkah uangku?" dan "mau beli X harga Y"; selain itu null
export function direct(text, s) {
  const q = text.trim(), price = priceOf(q), n = status(s)
  if (/^(aku |saya )?(mau|ingin|pengen|boleh)\b.*\bbeli\b/i.test(q) && price) {
    const r = TOOLS.simulasi_beli.run(s, { harga: price }), after = Math.max(0, Math.floor((n.free - price) / n.days))
    return { steps: [TOOLS.simulasi_beli.label], reply: format(`Batas harianmu berubah dari ${r.batas_sebelum} menjadi ${r.batas_sesudah} selama ${n.days} hari.`,
      price > n.free ? `Tunda dulu, uangmu kurang ${r.kurang}.` : after < n.limit / 2 ? 'Tunda sampai uang saku berikutnya, atau cari yang lebih murah.' : 'Masih aman, asal belanja harianmu mengikuti batas baru.') }
  }
  if (/^cukupkah uangku\??$/i.test(q)) return { steps: [TOOLS.ringkasan.label], reply: format(`Saldo ${rp(s.saldo)}, batas harian ${rp(n.limit)} untuk ${n.days} hari, hari ini terpakai ${rp(n.spent)}.`,
    n.short ? `Kamu kurang ${rp(n.short)}. Tunda belanja yang bukan kebutuhan.` : n.spent > n.limit ? 'Hari ini sudah lewat batas. Kurangi belanja besok.' : 'Cukup, kalau belanja harian tetap di bawah batas.') }
  return null
}
// cadangan saat LLM tidak bisa dipakai
export const offline = (text, s) => direct(text, s) || direct('Cukupkah uangku?', s)
