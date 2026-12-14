import { useState } from 'react'
import { toast } from 'sonner'
import { Sparkles, Check, Send, Wallet, ShoppingBag, TrendingUp, ArrowLeftRight, ChartPie, Target, Lightbulb, History, Upload, ShieldCheck } from 'lucide-react'
import { offline, direct, actions, OUT_OF_SCOPE_REPLY, SUGGESTED_QUESTIONS } from '../lib/tools.js'
import { CATS, COLORS, ago, rp, toNum, total, status, parseCSV, flow } from '../lib/data.js'
import { Card, Money, Field, Bar, Row, pct, CAT_ICON } from '../components/index.jsx'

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
      <Card title="Arus uang" icon={ArrowLeftRight} color="#3B78B8"><div className="row"><span>Pemasukan 30 hari</span><b>{rp(total(s, 'masuk', 30))}</b></div><div className="row"><span>Pengeluaran 30 hari</span><b className="neg">{rp(total(s, 'keluar', 30))}</b></div></Card>
      <Card icon={ChartPie} color="#7C5CB8" title="Anggaran bulan ini" side={pct(used, max)}><Bar value={used} max={max} label="Anggaran" /><p className="muted">{rp(used)} dari {rp(max)}</p></Card>
      <Card icon={Target} color="#C4544D" title={s.goal.name} side={pct(s.goal.have, s.goal.target)}><Goal g={s.goal} /><button className="btn" onClick={() => go('Savings')}>Atur tabungan</button></Card>
      <Card icon={Lightbulb} color="#A87415" title="AI Financial Insight" className="mint">{insight(s)}</Card>
      <Card icon={History} title="Transaksi terbaru">{sorted(s).slice(0, 3).map(t => <Row key={t.id} t={t} />)}<button className="btn" onClick={() => go('Activity', 'hist')}>Lihat semua</button></Card>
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
      <Card icon={Upload} color="#3B78B8" title="Import CSV"><p className="muted">tanggal,jenis,kategori,nominal,keterangan. Nominal tanpa titik. Import tidak mengubah saldo.</p><input type="file" accept=".csv,text/csv" aria-label="Pilih file CSV" onChange={csv} /></Card>
    </div> : <Card>
      <Select label="Filter kategori" value={cat} onChange={e => setCat(e.target.value)} options={[['', 'Semua'], ...catOptions]} />
      <Field label="Sejak tanggal" type="date" value={from} onChange={e => setFrom(e.target.value)} />
      {list.length ? list.map(t => <Row key={t.id} t={t} onDelete={remove} />) : <p className="muted">Tidak ada transaksi.</p>}
    </Card>}</div></>
}

export function Assistant({ s, chat, setChat, go, onlineConsent, setOnlineConsent }) {
  const [busy, setBusy] = useState(false)
  const send = async text => {
    if (!text.trim() || busy) return
    const history = [...chat, { role: 'user', content: text.trim() }]
    setChat(history)
    const local = direct(text, s)
    if (local) {
      setChat([...history, { role: 'assistant', content: local.reply, steps: local.steps }])
      return
    }
    if (!onlineConsent) {
      const out = offline(text, s)
      setChat([...history, { role: 'assistant', content: out.reply, steps: out.steps, offline: true }])
      return
    }
    setBusy(true)
    try {
      const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: history, state: s, consent: true }) })
      if (!r.ok) throw new Error(`Chat API returned ${r.status}`)
      const out = await r.json()
      if (typeof out.reply !== 'string') throw new Error('Chat API returned an invalid response')
      setChat([...history, { role: 'assistant', content: out.reply, steps: out.steps }])
    } catch {
      const out = offline(text, s)
      setChat([...history, { role: 'assistant', content: out.reply, steps: out.steps, offline: true }])
    } finally { setBusy(false) }
  }
  return <>
    <h1>Savora AI</h1>
    <div className="flex flex-col gap-3" aria-live="polite">
      {!chat.length && <Card title="Halo, aku Savi" icon={Sparkles}>Aku bisa mengecek datamu dan menjawab. Aku hanya bisa membaca, tidak mengubah data. Chat lokal tersedia tanpa mengirim data keluar dari perangkat.</Card>}
      {chat.map((m, i) => <div key={i} className={'bubble enter ' + m.role}>
        {m.steps?.map((x, j) => <div key={j} className="muted flex items-center gap-1"><Check size={14} />{x}</div>)}{m.content}
        {m.offline && <div className="muted">Mode lokal, tidak dikirim ke Gemini</div>}
        {m.role === 'assistant' && m.content === OUT_OF_SCOPE_REPLY && <div className="mt-2 flex flex-wrap gap-2">{SUGGESTED_QUESTIONS.map(q => <button key={q} type="button" className="chip" disabled={busy} onClick={() => send(q)}>{q}</button>)}</div>}
        {m.role === 'assistant' && i === chat.length - 1 && <div className="mt-2 flex flex-wrap gap-2">{actions(s).map(a => <button key={a.tab} type="button" className="chip" onClick={() => go(a.tab)}>{a.label}</button>)}</div>}
      </div>)}
      {busy && <div className="muted">Savi sedang mengecek…</div>}
    </div>
    {chat.at(-1)?.content !== OUT_OF_SCOPE_REPLY && <div className="my-3 flex flex-wrap gap-2">{[[Wallet, SUGGESTED_QUESTIONS[0]], [ShoppingBag, SUGGESTED_QUESTIONS[1]], [TrendingUp, SUGGESTED_QUESTIONS[2]]].map(([I, q]) => <button key={q} type="button" className="chip" disabled={busy} onClick={() => send(q)}><I size={16} />{q}</button>)}</div>}
    <label className="consent muted"><input type="checkbox" checked={onlineConsent} onChange={e => setOnlineConsent(e.target.checked)} /><span>Setujui pengiriman pesan chat dan data keuangan ke Google Gemini untuk jawaban online. Jika tidak dicentang, chat hanya diproses di perangkat.</span></label>
    <form className="flex gap-2" onSubmit={form((f, el) => { send(f.q); el.reset() })}><input name="q" aria-label="Pesan" placeholder="Tanya Savi" autoComplete="off" maxLength={500} /><button className="primary mt-1 rounded-xl px-4" aria-label="Kirim" disabled={busy}><Send size={18} /></button></form>
  </>
}

export function Budget({ s, setS }) {
  const save = form(f => { setS(p => ({ ...p, budget: Object.fromEntries(CATS.map(c => [c, toNum(f[c])])) })); toast('Anggaran tersimpan.') })
  const suggest = () => { setS(p => ({ ...p, budget: Object.fromEntries(CATS.map((c, i) => [c, Math.round(p.monthly * [.5, .15, .15, .1, .1][i])])) })); toast('Saran diterapkan.') }
  return <>
    <h1>Budget</h1>
    <form onSubmit={save}><div className="grid-cards">{CATS.map((c, i) => { const u = total(s, 'keluar', 30, c), m = s.budget[c]; return (
      <Card key={c} icon={CAT_ICON[c]} color={COLORS[i]} title={c} side={pct(u, m)}>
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
    <Card icon={ShieldCheck} title="Privasi"><p className="muted">Data hanya tersimpan di browser ini, kecuali Anda menyetujui chat online Gemini.</p><button className="btn" onClick={() => armed ? setS(null) : setArmed(true)}>{armed ? 'Ketuk lagi untuk menghapus' : 'Hapus dan kembalikan data contoh'}</button></Card></>
}
