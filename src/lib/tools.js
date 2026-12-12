import { CATS, total, status, mood, rp } from './data.js'

const mask = value => String(value).replace(/\S+@\S+/g, '[email]').replace(/\d[\d\s-]{7,}/g, '[nomor]')

export const TOOLS = {
  ringkasan: {
    label: 'Mengecek saldo dan anggaran',
    description: 'Saldo, batas belanja harian, sisa hari, anggaran per kategori (30 hari), target tabungan.',
    props: {},
    run: s => {
      const n = status(s)
      return {
        saldo: rp(s.saldo),
        batas_harian: rp(n.limit),
        terpakai_hari_ini: rp(n.spent),
        sisa_hari: n.days,
        kekurangan: rp(n.short),
        kondisi: mood(s),
        anggaran: CATS.map(c => ({ kategori: c, terpakai: rp(total(s, 'keluar', 30, c)), batas: rp(s.budget[c]) })),
        target: { nama: s.goal.name, terkumpul: rp(s.goal.have), total: rp(s.goal.target) }
      }
    }
  },
  transaksi: {
    label: 'Membaca riwayat transaksi',
    description: '20 transaksi terbaru, bisa disaring per kategori.',
    props: { kategori: { type: 'string', enum: CATS } },
    run: (s, { kategori } = {}) => [...s.tx]
      .filter(t => !kategori || t.cat === kategori)
      .sort((a, b) => b.d.localeCompare(a.d))
      .slice(0, 20)
      .map(t => ({ tanggal: t.d, jenis: t.type, kategori: t.cat, nominal: rp(t.amt), keterangan: mask(t.note) }))
  },
  simulasi_beli: {
    label: 'Mensimulasikan pembelian',
    description: 'Dampak pembelian terhadap batas harian.',
    props: { harga: { type: 'integer', minimum: 1 } },
    run: (s, { harga }) => {
      const n = status(s)
      if (!(harga > 0)) return { error: 'harga tidak valid' }
      return {
        harga: rp(harga),
        batas_sebelum: rp(n.limit),
        batas_sesudah: rp(Math.max(0, Math.floor((n.free - harga) / n.days))),
        kurang: rp(Math.max(0, harga - n.free)),
        sisa_hari: n.days
      }
    }
  }
}

export function offline(text, s) {
  const m = text.match(/(\d[\d.]*(?:,\d+)?)\s*(juta|jt|ribu|rb)?/i)
  const price = m ? Math.round(Number(m[1].replace(/\./g, '').replace(',', '.')) * (/^(juta|jt)$/i.test(m[2]) ? 1e6 : m[2] ? 1e3 : 1)) : 0
  if (/beli/i.test(text) && price) {
    const result = TOOLS.simulasi_beli.run(s, { harga: price })
    return {
      steps: [TOOLS.simulasi_beli.label],
      reply: `Kalau beli seharga ${result.harga}, batas harian berubah dari ${result.batas_sebelum} menjadi ${result.batas_sesudah}. Kekurangan: ${result.kurang}.`
    }
  }
  const result = TOOLS.ringkasan.run(s)
  return {
    steps: [TOOLS.ringkasan.label],
    reply: `Saldo ${result.saldo}. Batas harian ${result.batas_harian} untuk ${result.sisa_hari} hari, hari ini terpakai ${result.terpakai_hari_ini}.`
  }
}
