import { useState } from 'react'
import { toast } from 'sonner'
import { CATS, COLORS, ago, rp, toNum, total, status, parseCSV, flow } from '../lib/data.js'
import { Card, Money, Field, Bar, Row, pct } from '../components/index.jsx'

const form = fn => e => { e.preventDefault(); fn(Object.fromEntries(new FormData(e.currentTarget)), e.currentTarget) }
const sorted = s => [...s.tx].sort((a, b) => b.d.localeCompare(a.d))
const insight = s => {
  const [c, now, before] = CATS.map(c => [c, total(s, 'keluar', 7, c), total(s, 'keluar', 14, c, 7)]).sort((a, b) => b[1] - a[1])[0]
  return now ? `Pengeluaran terbesar 7 hari ini: ${c} ${rp(now)}${before ? `, minggu sebelumnya ${rp(before)}` : ''}.` : 'Catat transaksi untuk melihat pola belanjamu.'
}
const Goal = ({ g }) => <><Bar value={g.have} max={g.target} color="var(--pri)" label="Progres tabungan" /><p className="muted">{rp(g.have)} dari {rp(g.target)}</p></>
const Select = ({ label, options, ...p }) => <label className="field">{label}<select {...p}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
const catOptions = CATS.map(c => [c, c])

export function Home({ s, go }) {
  const n = status(s), used = CATS.reduce((a, c) => a + total(s, 'keluar', 30, c), 0), max = CATS.reduce((a, c) => a + s.budget[c], 0)
  return <>
    <h1>Halo, {s.name}</h1>
    <div className="grid-cards">
      <section className="card hero">Total saldo<div className="big">{rp(s.saldo)}</div>
        {n.late ? 'Perbarui tanggal uang saku di Profile.' : <>Aman dibelanjakan hari ini: <b>{rp(n.limit - n.spent)}</b>, {n.days} hari lagi</>}
        {n.short > 0 && <div>Kekurangan {rp(n.short)}</div>}</section>
      <Card><div className="row"><span>Pemasukan 30 hari</span><b>{rp(total(s, 'masuk', 30))}</b></div><div className="row"><span>Pengeluaran 30 hari</span><b className="neg">{rp(total(s, 'keluar', 30))}</b></div></Card>
      <Card title="Anggaran bulan ini" side={pct(used, max)}><Bar value={used} max={max} label="Anggaran" /><p className="muted">{rp(used)} dari {rp(max)}</p></Card>
      <Card title={s.goal.name} side={pct(s.goal.have, s.goal.target)}><Goal g={s.goal} /><button className="btn" onClick={() => go('Savings')}>Atur tabungan</button></Card>
      <Card title="AI Financial Insight" className="mint">{insight(s)}</Card>
      <Card title="Transaksi terbaru">{sorted(s).slice(0, 3).map(t => <Row key={t.id} t={t} />)}<button className="btn" onClick={() => go('Activity', 'hist')}>Lihat semua</button></Card>
    </div></>
}

export function Activity({ s, setS, sub, setSub }) {
  const [cat, setCat] = useState(''), [from, setFrom] = useState(''), [round, setRound] = useState(0)
  const add = form(f => {
    const t = { id: crypto.randomUUID(), d: ago(0), amt: toNum(f.amt), cat: f.cat, note: f.note.trim(), type: f.type }
    if (!t.amt) return toast.error('Isi nominal lebih dari 0.')
    setS(p => ({ ...p, saldo: p.saldo + flow(t, 1), tx: [...p.tx, t] })); setRound(r => r + 1); toast('Transaksi tersimpan.')
  })
  const remove = t => {
    setS(p => ({ ...p, saldo: p.saldo + flow(t, -1), tx: p.tx.filter(x => x.id !== t.id) }))
    toast('Transaksi dihapus.', { duration: 6000, action: { label: 'Urungkan', onClick: () => setS(p => ({ ...p, saldo: p.saldo + flow(t, 1), tx: [...p.tx, t] })) } })
  }
  const csv = async e => {
    const input = e.target, file = input.files[0]
    if (!file) return
    try {
      const rows = parseCSV(await file.text()), ok = rows.filter(Boolean)
      const add = ok.filter(r => !s.tx.some(t => t.d === r.d && t.amt === r.amt && t.note === r.note && t.type === r.type))
      setS(p => ({ ...p, tx: [...p.tx, ...add] }))
      toast(`${add.length} diimport, ${ok.length - add.length} duplikat, ${rows.length - ok.length} tidak valid.`)
    } catch { toast.error('File tidak bisa dibaca.') }
    input.value = ''
  }
  const list = sorted(s).filter(t => (!cat || t.cat === cat) && (!from || t.d >= from))
  return <>
    <h1>Activity</h1>
    <div className="seg">{[['add', 'Catat'], ['hist', 'Riwayat']].map(([k, l]) => <button key={k} className="btn" aria-pressed={sub === k} onClick={() => setSub(k)}>{l}</button>)}</div>
    <div key={sub} className="enter">{sub === 'add' ? <div className="grid-cards">
      <form key={round} className="card" onSubmit={add}><Money label="Nominal" name="amt" />
        <Select label="Jenis" name="type" options={[['keluar', 'Pengeluaran'], ['masuk', 'Pemasukan'], ['pindah', 'Pindah dana']]} />
        <Select label="Kategori" name="cat" options={catOptions} /><Field label="Keterangan" name="note" /><button className="btn primary">Simpan</button></form>
      <Card title="Import CSV"><p className="muted">tanggal,jenis,kategori,nominal,keterangan. Nominal tanpa titik. Import tidak mengubah saldo.</p><input type="file" accept=".csv,text/csv" aria-label="Pilih file CSV" onChange={csv} /></Card>
    </div> : <Card>
      <Select label="Filter kategori" value={cat} onChange={e => setCat(e.target.value)} options={[['', 'Semua'], ...catOptions]} />
      <Field label="Sejak tanggal" type="date" value={from} onChange={e => setFrom(e.target.value)} />
      {list.length ? list.map(t => <Row key={t.id} t={t} onDelete={remove} />) : <p className="muted">Tidak ada transaksi.</p>}
    </Card>}</div></>
}

export function Assistant({ s }) {
  const [ask, setAsk] = useState(null), n = status(s)
  const rest = ask && n.free - ask.price, after = ask && Math.max(0, Math.floor(rest / n.days))
  return <>
    <h1>Savora AI</h1>
    <div className="grid-cards">
      <form className="card" onSubmit={form(f => toNum(f.price) ? setAsk({ item: f.item, price: toNum(f.price) }) : toast.error('Isi harga barang.'))}>
        <h2 className="mb-2 font-bold">Boleh beli ini?</h2><Field label="Nama barang" name="item" /><Money label="Harga" name="price" /><button className="btn primary">Tanya Savora</button></form>
      {ask && <Card><div className="row"><span>Batas harian sekarang</span><b>{rp(n.limit)}</b></div><div className="row"><span>Jika beli {ask.item || 'barang ini'}</span><b className={rest < 0 ? 'neg' : ''}>{rp(after)}</b></div>
        <p>{rest < 0 ? `Kurang ${rp(-rest)} tanpa memakai tabungan atau uang tagihan. Lebih aman ditunda.` : after < n.limit / 2 ? 'Bisa, tapi batas harianmu turun lebih dari setengah.' : 'Masih aman. Keputusan tetap di tanganmu.'}</p></Card>}
      <Card title="Allowance Survival Planner" className="mint">{n.late ? 'Perbarui tanggal uang saku dulu.' : `Belanja maksimal ${rp(n.limit)} per hari agar cukup ${n.days} hari.`}</Card>
      <Card title="Pola belanja" className="mint">{insight(s)}</Card>
    </div><p className="muted">Jawaban masih memakai aturan dan template, belum LLM.</p></>
}

export function Budget({ s, setS }) {
  const save = form(f => { setS(p => ({ ...p, budget: Object.fromEntries(CATS.map(c => [c, toNum(f[c])])) })); toast('Anggaran tersimpan.') })
  const suggest = () => { setS(p => ({ ...p, budget: Object.fromEntries(CATS.map((c, i) => [c, Math.round(p.monthly * [.5, .15, .15, .1, .1][i])])) })); toast('Saran diterapkan.') }
  return <>
    <h1>Budget</h1>
    <form onSubmit={save}><div className="grid-cards">{CATS.map((c, i) => { const u = total(s, 'keluar', 30, c), m = s.budget[c]; return (
      <Card key={c} title={<><span className="dot" style={{ background: COLORS[i] }} />{c}</>} side={pct(u, m)}>
        <Bar value={u} max={m} color={COLORS[i]} label={c} /><p className="muted">{rp(u)} dari {rp(m)}{u > m && <span className="neg">, lewat batas</span>}</p>
        <Money key={m} label={'Anggaran ' + c} name={c} value={m} /></Card>) })}</div>
      <button className="btn primary">Simpan anggaran</button></form>
    <button className="btn mt-4" onClick={suggest}>Pakai saran alokasi (contoh)</button><p className="muted">50% makan, 15% transport, 15% kuliah, 10% hiburan, 10% lainnya.</p></>
}

export function Savings({ s, setS }) {
  const g = s.goal, weeks = Math.ceil((new Date(g.due) - new Date(ago(0))) / 6048e5)
  return <>
    <h1>Savings Planner</h1>
    <Card><Goal g={g} /><p>{g.have >= g.target ? 'Target tercapai.' : weeks > 0 ? `Sisihkan sekitar ${rp(Math.ceil((g.target - g.have) / weeks))} per minggu.` : 'Tenggat sudah lewat.'}</p></Card>
    <form className="card" onSubmit={form(f => { setS(p => ({ ...p, goal: { name: f.name, target: toNum(f.target), have: toNum(f.have), due: f.due } })); toast('Target tersimpan.') })}>
      <Field label="Nama target" name="name" defaultValue={g.name} /><Money label="Nominal target" name="target" value={g.target} /><Money label="Sudah terkumpul" name="have" value={g.have} />
      <Field label="Tenggat" name="due" type="date" defaultValue={g.due} /><button className="btn primary">Simpan target</button></form></>
}

export function Profile({ s, setS, close }) {
  const [error, setError] = useState(''), [armed, setArmed] = useState(false)
  return <>
    <div className="row"><h1>Profile</h1><button className="px-3 text-2xl" aria-label="Tutup profil" onClick={close}>×</button></div>
    <form className="card" onSubmit={form(f => {
      if (!f.next) return setError('Isi tanggal uang saku berikutnya.')
      setS(p => ({ ...p, name: f.name.trim() || 'Mahasiswa', next: f.next, monthly: toNum(f.monthly), saldo: toNum(f.saldo), bills: toNum(f.bills), set: toNum(f.set) })); close(); toast('Profil tersimpan.')
    })}>
      <Field label="Nama" name="name" defaultValue={s.name} /><Money label="Uang bulanan" name="monthly" value={s.monthly} /><Money label="Saldo sekarang" name="saldo" value={s.saldo} />
      <Field label="Uang saku berikutnya" name="next" type="date" defaultValue={s.next} /><Money label="Tagihan belum dibayar" name="bills" value={s.bills} /><Money label="Sisihan tabungan periode ini" name="set" value={s.set} />
      {error && <p className="neg" role="alert">{error}</p>}<button className="btn primary">Simpan</button></form>
    <Card title="Privasi"><p className="muted">Data hanya tersimpan di browser ini.</p><button className="btn" onClick={() => armed ? setS(null) : setArmed(true)}>{armed ? 'Ketuk lagi untuk menghapus' : 'Hapus dan kembalikan data contoh'}</button></Card></>
}
