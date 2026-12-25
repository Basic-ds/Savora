import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Check, Send, Wallet, ShoppingBag, TrendingUp, ArrowLeftRight, ChartPie, Target, Lightbulb, History, Upload, ShieldCheck, CalendarClock, MessageCircle } from 'lucide-react'
import { offline, direct, actions } from '../lib/tools.js'
import { check, apply } from '../lib/edits.js'
import { record, revert } from '../lib/undo.js'
import { toHistory } from '../lib/history.js'
import { ACCENT } from '../lib/accent.js'
import { Account } from '../components/Account.jsx'
import { resolvePick } from '../lib/decide.js'
import { DecisionCard } from '../components/DecisionCard.jsx'
import { ProposalCard } from '../components/ProposalCard.jsx'
import { CATS, COLORS, ago, rp, toNum, total, status, parseCSV, flow, balance, cleanName } from '../lib/data.js'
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
    <h1>Ringkasan {new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</h1>
    <div className="grid-cards">
      <section className="card hero">Total saldo<div className="big">{rp(balance(s))}</div>
        {n.late ? 'Perbarui tanggal uang saku di Profile.' : <>Aman dibelanjakan hari ini: <b>{rp(n.limit - n.spent)}</b>, {n.days} hari lagi</>}
        {n.short > 0 && <div>Kekurangan {rp(n.short)}</div>}</section>
      <Card title="Arus uang" icon={ArrowLeftRight} color={ACCENT.arus}><div className="row"><span>Pemasukan 30 hari</span><b className="pos">{rp(total(s, 'masuk', 30))}</b></div><div className="row"><span>Pengeluaran 30 hari</span><b className="neg">{rp(total(s, 'keluar', 30))}</b></div></Card>
      <Card icon={ChartPie} color={ACCENT.anggaran} title="Anggaran bulan ini" side={pct(used, max)}><Bar value={used} max={max} label="Anggaran" /><p className="muted">{rp(used)} dari {rp(max)}</p></Card>
      <Card icon={Target} color={ACCENT.target} title={s.goal.name} side={pct(s.goal.have, s.goal.target)}><Goal g={s.goal} /><button className="btn" onClick={() => go('Savings')}>Atur tabungan</button></Card>
      <Card icon={Lightbulb} color={ACCENT.insight} title="AI Financial Insight">{insight(s)}</Card>
      <Card icon={History} color={ACCENT.riwayat} title="Transaksi terbaru">{sorted(s).slice(0, 3).map(t => <Row key={t.id} t={t} />)}<button className="btn" onClick={() => go('Activity', 'hist')}>Lihat semua</button></Card>
    </div></>
}

export function Activity({ s, setS, sub, setSub }) {
  const [cat, setCat] = useState(''), [from, setFrom] = useState(''), [round, setRound] = useState(0)
  const add = form(f => {
    const t = { id: crypto.randomUUID(), d: ago(0), amt: toNum(f.amt), cat: f.cat, note: f.note.trim(), type: f.type, at: new Date().toISOString() }
    if (!t.amt) return toast.error('Isi nominal lebih dari 0.')
    setS(p => ({ ...p, tx: [...p.tx, t] })); setRound(r => r + 1); toast('Transaksi tersimpan.')
  })
  const remove = t => {
    setS(p => ({ ...p, tx: p.tx.filter(x => x.id !== t.id) }))
    toast('Transaksi dihapus.', { duration: 6000, action: { label: 'Urungkan', onClick: () => setS(p => ({ ...p, tx: [...p.tx, t] })) } })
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
      <Card icon={Upload} color={ACCENT.impor} title="Import CSV"><p className="muted">tanggal,jenis,kategori,nominal,keterangan. Nominal tanpa titik. Import tidak mengubah saldo.</p><input type="file" accept=".csv,text/csv" aria-label="Pilih file CSV" onChange={csv} /></Card>
    </div> : <Card>
      <Select label="Filter kategori" value={cat} onChange={e => setCat(e.target.value)} options={[['', 'Semua'], ...catOptions]} />
      <Field label="Sejak tanggal" type="date" value={from} onChange={e => setFrom(e.target.value)} />
      {list.length ? list.map(t => <Row key={t.id} t={t} onDelete={remove} />) : <p className="muted">Tidak ada transaksi.</p>}
    </Card>}</div></>
}

export function Assistant({ s, setS, getS, chat, setChat, go }) {
  const [busy, setBusy] = useState(false)
  const decided = useRef(new Set())
  // state terbaru dari ref: validasi terhadap data terkini, bukan cuplikan saat kartu dibuat
  const stateRef = useRef(s)
  stateRef.current = s
  const patchProposal = (proposalId, patch) =>
    setChat(prev => prev.map(m => ({ ...m, proposals: m.proposals?.map(p => (p.id === proposalId ? { ...p, ...patch } : p)) })))
  const commit = state => { stateRef.current = state; setS(state) }
  const undo = (id, rec) => {
    const r = revert(getS(), rec) // getS: data terbaru, juga saat toast ditekan dari halaman lain
    if (!r.ok) return toast.error('Data ini sudah diubah lagi, jadi tidak bisa diurungkan.')
    commit(r.state)
    patchProposal(id, { status: 'diurungkan', record: undefined })
    toast('Perubahan diurungkan.')
  }
  const approve = proposal => {
    if (decided.current.has(proposal.id)) return // jangan terapkan dua kali
    decided.current.add(proposal.id)
    const prev = stateRef.current
    if (!check(prev, proposal).ok) {
      patchProposal(proposal.id, { status: 'batal' })
      return toast.error('Data sudah berubah sejak usulan dibuat. Usulan dibatalkan, periksa lagi datamu.')
    }
    const next = apply(prev, proposal).state, rec = record(prev, next)
    commit(next)
    patchProposal(proposal.id, { status: 'disetujui', record: rec })
    toast('Perubahan diterapkan.', { duration: 6000, action: { label: 'Urungkan', onClick: () => undo(proposal.id, rec) } })
  }
  const choose = (mi, oi) => {
    const o = chat[mi].decision.options[oi]
    if (!o?.proposals?.length || o.picked) return
    const { cards, message } = resolvePick(s, o, () => crypto.randomUUID())
    if (message) toast(message)
    setChat(prev => prev.map((m, i) => i !== mi ? m : { ...m, proposals: [...(m.proposals || []), ...cards], decision: { ...m.decision, options: m.decision.options.map((x, k) => k === oi ? { ...x, picked: true } : x) } }))
  }
  const reject = proposal => { if (decided.current.has(proposal.id)) return; decided.current.add(proposal.id); patchProposal(proposal.id, { status: 'ditolak' }) }
  const send = async text => {
    if (!text.trim() || busy) return
    const history = [...chat, { role: 'user', content: text.trim() }]
    setChat(history); setBusy(true)
    const pending = chat.at(-1)?.proposals?.some(p => p.status === 'menunggu')
    let out = pending && /^(update|terapkan|oke|ok|gas|iya|ya)\W*$/i.test(text.trim()) ? { reply: 'Tekan Setujui pada kartu di atas untuk menerapkan.' } : direct(text, s)
    if (!out) try {
      const r = await fetch('/api/chat', { method: 'POST', body: JSON.stringify({ messages: toHistory(history).slice(-30), state: { ...s, today: ago(0), tx: s.tx.filter(t => t.d > ago(90)) } }) })
      if (!r.ok) throw new Error()
      out = await r.json()
    } catch { out = { ...offline(text, s), offline: true } }
    // cuplikan before/after diambil sekarang: setelah diterapkan, check() terhadap
    // data baru akan menampilkan nilai yang sudah berubah sebagai "sebelum"
    const proposals = (out.proposals || []).map(p => {
      const v = check(s, p)
      return v.ok ? { ...p, before: v.before, after: v.after, status: 'menunggu' } : { ...p, before: '', after: '', status: 'batal', error: v.error }
    })
    setChat([...history, { role: 'assistant', content: out.reply, steps: out.steps, offline: out.offline, cached: out.cached, proposals, decision: out.decision }]); setBusy(false)
  }
  return <>
    <div className="flex items-start justify-between"><h1>Savora AI</h1>{chat.length > 0 && <button className="chip" disabled={busy} onClick={() => setChat([])}>Hapus chat</button>}</div>
    <div className="flex flex-col gap-3" aria-live="polite">
      {!chat.length && <Card title="Savi" icon={MessageCircle} color={ACCENT.savi}>Tanyakan saldo, batas harian, atau rencana tabungan. Aku bisa menyiapkan perubahan data, dan kamu yang menyetujuinya.</Card>}
      {chat.map((m, i) => <div key={i} className={'bubble enter ' + m.role}>
        {m.steps?.map((x, j) => <div key={j} className="muted flex items-center gap-1"><Check size={14} />{x}</div>)}{m.role === 'assistant' ? m.content.split('\n').filter(Boolean).map((l, j) => { const [, head, rest] = l.match(/^(Analisis:|Saran:)?\s*(.*)$/); return <p key={j} className={head ? 'mt-2' : ''}>{head && <b className="block">{head.slice(0, -1)}</b>}{rest}</p> }) : m.content}
        {m.offline && <div className="muted">Mode tanpa LLM</div>}{m.cached && <div className="muted">Dari jawaban sebelumnya</div>}
        {m.decision && <DecisionCard decision={m.decision} onPick={oi => choose(i, oi)} />}
        {m.proposals?.map(p => <ProposalCard key={p.id} proposal={p} status={p.status} onApprove={approve} onReject={reject} onUndo={p => undo(p.id, p.record)} />)}
        {m.role === 'assistant' && i === chat.length - 1 && <div className="mt-2 flex flex-wrap gap-2">{actions(s).map(a => <button key={a.tab} className="chip" onClick={() => go(a.tab)}>{a.label}</button>)}</div>}</div>)}
      {busy && <div className="muted">Savi sedang mengecek…</div>}
    </div>
    <div className="my-3 flex flex-wrap gap-2">{[[Wallet, 'Cukupkah uangku?'], [ShoppingBag, 'Mau beli sepatu 300 ribu'], [TrendingUp, 'Apa pola belanjaku?']].map(([I, q]) => <button key={q} className="chip" onClick={() => send(q)}><I size={16} />{q}</button>)}</div>
    <form className="flex gap-2" onSubmit={form((f, el) => { send(f.q); el.reset() })}><input name="q" autoComplete="off" aria-label="Pesan" placeholder="Tanya Savi" maxLength={500} /><button className="primary mt-1 rounded-xl px-4" aria-label="Kirim"><Send size={18} /></button></form>
    <div className="grid-cards mt-4">
      <Card title="Allowance Survival Planner" icon={CalendarClock} color={ACCENT.survival}>{status(s).late ? 'Perbarui tanggal uang saku di Profile dulu.' : `Belanja maksimal ${rp(status(s).limit)} per hari agar cukup ${status(s).days} hari.`}</Card>
      <Card title="Pola belanja" icon={ChartPie} color={ACCENT.pola}>{insight(s)}</Card>
    </div>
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

export function Profile({ s, setS, close, account }) {
  const [error, setError] = useState(''), [armed, setArmed] = useState(false)
  return <>
    <div className="row"><h1>Profile</h1><button className="px-3 text-2xl" aria-label="Tutup profil" onClick={close}>×</button></div>
    {account && <Account account={account} />}
    <form className="card" onSubmit={form(f => {
      if (!f.next) return setError('Isi tanggal uang saku berikutnya.')
      setS(p => ({ ...p, name: cleanName(f.name), next: f.next, monthly: toNum(f.monthly), saldoBase: toNum(f.saldo) === balance(p) ? p.saldoBase : { amount: toNum(f.saldo), at: new Date().toISOString() }, bills: toNum(f.bills), set: toNum(f.set) })); close(); toast('Profil tersimpan.')
    })}>
      <Field label="Nama tampilan" name="name" defaultValue={s.name} maxLength={20} /><Money label="Uang bulanan" name="monthly" value={s.monthly} /><Money label="Saldo sekarang" name="saldo" value={balance(s)} />
      <Field label="Uang saku berikutnya" name="next" type="date" defaultValue={s.next} /><Money label="Tagihan belum dibayar" name="bills" value={s.bills} /><Money label="Sisihan tabungan periode ini" name="set" value={s.set} />
      {error && <p className="neg" role="alert">{error}</p>}<button className="btn primary">Simpan</button></form>
    <Card icon={Wallet} color={ACCENT.ewallet} title="E-wallet"><p className="muted">DANA belum tersambung. Gunakan import CSV di Activity.</p></Card>
    <Card icon={ShieldCheck} color={ACCENT.privasi} title="Privasi"><p className="muted">Data hanya tersimpan di browser ini.</p><button className="btn" onClick={() => armed ? setS(null) : setArmed(true)}>{armed ? 'Ketuk lagi untuk menghapus' : 'Hapus dan kembalikan data contoh'}</button></Card></>
}
