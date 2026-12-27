import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Check, Send, Wallet, ShoppingBag, TrendingUp, ArrowLeftRight, ArrowDownLeft, ArrowUpRight, ChartPie, Target, Lightbulb, History, SquarePen, Upload, ShieldCheck, CalendarClock, MessageCircle, Package } from 'lucide-react'
import { offline, direct, actions } from '../lib/tools.js'
import { check, apply } from '../lib/edits.js'
import { record, revert } from '../lib/undo.js'
import { ACCENT } from '../lib/accent.js'
import { Account } from '../components/Account.jsx'
import { resolvePick } from '../lib/decide.js'
import { DecisionCard } from '../components/DecisionCard.jsx'
import { ProposalCard } from '../components/ProposalCard.jsx'
import { DonutChart } from '../components/DonutChart.jsx'
import { CATS, ACTIVITY_CATS, BUDGET_SHARES, TEXT_MAX, ago, hhmm, txTime, rp, toNum, total, budgetAlloc, toLegacyBudget, activitySpent, spentByCat, catColor, status, parseCSV, balance, cleanName, cleanText, newId } from '../lib/data.js'
import { Card, Money, Field, Bar, Row, pct, CAT_ICON } from '../components/index.jsx'

const TX_TYPES = [
  ['keluar', 'Pengeluaran', ArrowUpRight, '#C4544D'],
  ['masuk', 'Pemasukan', ArrowDownLeft, '#27866B'],
]

const form = fn => e => { e.preventDefault(); fn(Object.fromEntries(new FormData(e.currentTarget)), e.currentTarget) }
const sorted = s => [...s.tx].sort((a, b) => b.d.localeCompare(a.d) || txTime(b).localeCompare(txTime(a)) || (b.at || '').localeCompare(a.at || ''))
const insight = s => {
  const [c, now, before] = CATS.map(c => [c, total(s, 'keluar', 7, c), total(s, 'keluar', 14, c, 7)]).sort((a, b) => b[1] - a[1])[0]
  return now ? `Pengeluaran terbesar 7 hari ini: ${c} ${rp(now)}${before ? `, minggu sebelumnya ${rp(before)}` : ''}.` : 'Catat transaksi untuk melihat pola belanjamu.'
}
const Goal = ({ g }) => <><Bar value={g.have} max={g.target} color="var(--pri)" label="Progres tabungan" /><p className="muted">{rp(g.have)} dari {rp(g.target)}</p></>

function DailyLimit({ n }) {
  const { spent, limit, late } = n
  const left = limit - spent
  const isOver = left < 0
  const overAmt = isOver ? -left : 0
  const ratio = limit > 0 ? spent / limit : (spent > 0 ? 2 : 0)
  const spentPct = isOver ? (spent > 0 ? (limit / spent) * 100 : 0) : (limit > 0 ? Math.min(100, (spent / limit) * 100) : 0)
  const remPct = isOver ? (spent > 0 ? (overAmt / spent) * 100 : 100) : (limit > 0 ? Math.max(0, 100 - spentPct) : 0)
  const accent = isOver ? '#C4544D' : ratio >= 0.8 ? '#D0743C' : '#27866B'
  const sideLabel = late ? '–' : isOver ? (limit > 0 ? `Terpakai ${Math.round((spent / limit) * 100)}%` : 'Lewat') : (limit > 0 ? `Terpakai ${pct(spent, limit)}` : '–')

  return (
    <Card icon={CalendarClock} color={accent} title="Batas harian" side={<span className={isOver ? 'neg' : ''}>{sideLabel}</span>}>
      {late ? (
        <>
          <p className="muted">Perbarui tanggal uang saku di Profile untuk menghitung batas harian.</p>
          <div className="row mt-2"><span className="muted">Terpakai hari ini</span><b>{rp(spent)}</b></div>
        </>
      ) : (
        <>
          <div className={'daily-focus' + (isOver ? ' is-over' : '')}>
            <span className="daily-focus-label">
              <span className="daily-stat-dot" style={{ background: isOver ? 'var(--neg)' : 'var(--pri)' }} aria-hidden="true" />
              {isOver ? 'Lewat batas hari ini' : 'Aman sisa hari ini'}
            </span>
            <div className={'daily-focus-val ' + (isOver ? 'neg' : 'pos')}>{rp(isOver ? overAmt : left)}</div>
          </div>
          <div className="daily-bar-wrap" role="img" aria-label={isOver ? `Terpakai ${rp(spent)}, lewat batas ${rp(overAmt)} dari batas harian ${rp(limit)}` : `Terpakai ${rp(spent)}, aman dibelanjakan ${rp(left)} dari batas harian ${rp(limit)}`}>
            <div className="daily-bar">
              {isOver ? (
                <>
                  {limit > 0 && <div className="daily-seg limit" style={{ width: `${spentPct}%` }} />}
                  <div className="daily-seg over" style={{ width: `${remPct}%` }} />
                </>
              ) : (
                <>
                  {spent > 0 && <div className={'daily-seg spent' + (ratio >= 0.8 ? ' warn' : '')} style={{ width: `${spentPct}%` }} />}
                  {left > 0 && <div className="daily-seg safe" style={{ width: `${remPct}%` }} />}
                </>
              )}
            </div>
            {isOver && limit > 0 && <span className="daily-mark" style={{ left: `${spentPct}%` }} aria-hidden="true" />}
          </div>
          <div className="daily-stats">
            <div className="daily-stat">
              <span className="daily-stat-label">
                {!isOver && <span className="daily-stat-dot" style={{ background: ratio >= 0.8 ? '#D0743C' : '#3B78B8' }} aria-hidden="true" />}
                Terpakai
              </span>
              <span className="daily-stat-val">{rp(spent)}</span>
            </div>
            <div className="daily-stat daily-stat-end">
              <span className="daily-stat-label">
                {isOver && <span className="daily-stat-dot" style={{ background: 'color-mix(in srgb, var(--pri) 65%, var(--card))' }} aria-hidden="true" />}
                Batas harian
              </span>
              <span className="daily-stat-val">{rp(limit)}</span>
            </div>
          </div>
          {isOver && <p className="muted mt-2">Garis vertikal menandai batas harian {rp(limit)}.</p>}
        </>
      )}
    </Card>
  )
}

function BudgetSummary({ used, max }) {
  const rem = max - used
  const isOver = rem < 0
  const overAmt = isOver ? -rem : 0
  const ratio = max > 0 ? used / max : (used > 0 ? 2 : 0)
  const firstPct = isOver ? (used > 0 ? (max / used) * 100 : 0) : (max > 0 ? Math.min(100, (used / max) * 100) : 0)
  const secondPct = isOver ? (used > 0 ? (overAmt / used) * 100 : 100) : (max > 0 ? Math.max(0, 100 - firstPct) : 0)
  return (
    <Card icon={ChartPie} color={ACCENT.anggaran} title="Anggaran bulan ini" side={max > 0 ? `Terpakai ${pct(used, max)}` : '–'}>
      <div className={'daily-focus' + (isOver ? ' is-over' : '')}>
        <span className="daily-focus-label">
          <span className="daily-stat-dot" style={{ background: isOver ? 'var(--neg)' : 'var(--pri)' }} aria-hidden="true" />
          {isOver ? 'Lewat anggaran' : 'Sisa anggaran'}
        </span>
        <div className={'daily-focus-val ' + (isOver ? 'neg' : 'pos')}>{rp(isOver ? overAmt : rem)}</div>
      </div>
      <div className="daily-bar-wrap" role="img" aria-label={isOver ? `Terpakai ${rp(used)}, lewat anggaran ${rp(overAmt)} dari ${rp(max)}` : `Terpakai ${rp(used)}, sisa anggaran ${rp(rem)} dari ${rp(max)}`}>
        <div className="daily-bar">
          {isOver ? (
            <>
              {max > 0 && <div className="daily-seg limit" style={{ width: `${firstPct}%` }} />}
              <div className="daily-seg over" style={{ width: `${secondPct}%` }} />
            </>
          ) : (
            <>
              {used > 0 && <div className={'daily-seg spent' + (ratio >= 0.8 ? ' warn' : '')} style={{ width: `${firstPct}%` }} />}
              {rem > 0 && <div className="daily-seg safe" style={{ width: `${secondPct}%` }} />}
            </>
          )}
        </div>
        {isOver && max > 0 && <span className="daily-mark" style={{ left: `${firstPct}%` }} aria-hidden="true" />}
      </div>
      <div className="daily-stats">
        <div className="daily-stat">
          <span className="daily-stat-label">
            {!isOver && <span className="daily-stat-dot" style={{ background: ratio >= 0.8 ? '#D0743C' : '#3B78B8' }} aria-hidden="true" />}
            Terpakai
          </span>
          <span className="daily-stat-val">{rp(used)}</span>
        </div>
        <div className="daily-stat daily-stat-end">
          <span className="daily-stat-label">
            {isOver && <span className="daily-stat-dot" style={{ background: 'color-mix(in srgb, var(--pri) 65%, var(--card))' }} aria-hidden="true" />}
            Total anggaran
          </span>
          <span className="daily-stat-val">{rp(max)}</span>
        </div>
      </div>
    </Card>
  )
}

function GoalCard({ g, onEdit }) {
  const left = Math.max(0, g.target - g.have)
  const done = g.target > 0 && g.have >= g.target
  const fillPct = g.target > 0 ? Math.min(100, (g.have / g.target) * 100) : 0
  return (
    <Card icon={Target} color={ACCENT.target} title="Target tabungan" side={g.target > 0 ? `Terkumpul ${pct(g.have, g.target)}` : '–'}>
      <p className="muted mb-2">{g.name}</p>
      <div className="daily-focus">
        <span className="daily-focus-label">
          <span className="daily-stat-dot" style={{ background: 'var(--pri)' }} aria-hidden="true" />
          {done ? 'Target tercapai' : 'Terkumpul'}
        </span>
        <div className="daily-focus-val pos">{rp(g.have)}</div>
      </div>
      <div className="daily-bar-wrap" role="progressbar" aria-label="Progres tabungan" aria-valuenow={g.have} aria-valuemin={0} aria-valuemax={g.target}>
        <div className="daily-bar">
          {g.have > 0 && <div className="daily-seg safe" style={{ width: `${fillPct}%` }} />}
        </div>
      </div>
      <div className="daily-stats">
        <div className="daily-stat">
          <span className="daily-stat-label">Kurang lagi</span>
          <span className="daily-stat-val">{rp(left)}</span>
        </div>
        <div className="daily-stat daily-stat-end">
          <span className="daily-stat-label">Target</span>
          <span className="daily-stat-val">{rp(g.target)}</span>
        </div>
      </div>
      <button className="btn mt-3" onClick={onEdit}>Atur tabungan</button>
    </Card>
  )
}

export function Home({ s, go }) {
  const alloc = budgetAlloc(s)
  const n = status(s), left = n.limit - n.spent, used = ACTIVITY_CATS.reduce((a, c) => a + activitySpent(s, c, 30), 0), max = ACTIVITY_CATS.reduce((a, c) => a + alloc[c], 0)
  return <>
    <h1>Ringkasan {new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</h1>
    <div className="grid-cards">
      <section className="card hero">Total saldo<div className="big">{rp(balance(s))}</div>
        {n.late ? 'Perbarui tanggal uang saku di Profile.' : left < 0 ? <>Lewat batas hari ini: <b>{rp(-left)}</b>, {n.days} hari lagi</> : <>Aman dibelanjakan hari ini: <b>{rp(left)}</b>, {n.days} hari lagi</>}
        {n.short > 0 && <div>Kekurangan {rp(n.short)}</div>}</section>
      <DailyLimit n={n} />
      <Card title="Arus uang" icon={ArrowLeftRight} color={ACCENT.arus}><div className="row"><span>Pemasukan 30 hari</span><b className="pos">{rp(total(s, 'masuk', 30))}</b></div><div className="row"><span>Pengeluaran 30 hari</span><b className="neg">{rp(total(s, 'keluar', 30))}</b></div></Card>
      <BudgetSummary used={used} max={max} />
      <GoalCard g={s.goal} onEdit={() => go('Savings')} />
      <Card icon={History} color={ACCENT.riwayat} title="Transaksi terbaru"><div className="tx-list">{sorted(s).slice(0, 3).map(t => <Row key={t.id} t={t} />)}</div><button className="btn mt-2" onClick={() => go('Activity', 'hist')}>Lihat semua</button></Card>
      <Card icon={Lightbulb} color={ACCENT.insight} title="AI Financial Insight" className="span-2">{insight(s)}</Card>
    </div></>
}

export function Activity({ s, setS, sub, setSub }) {
  const [kind, setKind] = useState(''), [cats, setCats] = useState([]), [from, setFrom] = useState(''), [round, setRound] = useState(0)
  const [txType, setTxType] = useState('keluar'), [txCat, setTxCat] = useState(ACTIVITY_CATS[0]), [amtErr, setAmtErr] = useState('')
  const add = form(f => {
    const now = new Date()
    const t = { id: newId(), d: ago(0), time: hhmm(now), amt: toNum(f.amt), cat: txType === 'keluar' ? txCat : 'Lainnya', note: cleanText(f.note), type: txType, at: now.toISOString() }
    if (!t.amt) return setAmtErr('Isi nominal lebih dari 0.')
    setAmtErr('')
    setS(p => ({ ...p, tx: [...p.tx, t] })); setRound(r => r + 1); setTxType('keluar'); setTxCat(ACTIVITY_CATS[0]); toast('Transaksi tersimpan.')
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
  const legacyExpenseCats = s.tx.filter(t => t.type === 'keluar' && t.cat !== 'Makan' && !ACTIVITY_CATS.includes(t.cat)).map(t => t.cat)
  const filterCats = [...new Set([...ACTIVITY_CATS, ...legacyExpenseCats])]
  const toggleCat = c => setCats(cur => cur.includes(c) ? cur.filter(x => x !== c) : [...cur, c])
  const matchesCat = t => {
    if (!cats.length) return true
    if (t.type !== 'keluar') return false
    return cats.some(c => c === 'Makan & Minum' ? (t.cat === 'Makan & Minum' || t.cat === 'Makan') : t.cat === c)
  }
  const list = sorted(s).filter(t => (!kind || t.type === kind) && matchesCat(t) && (!from || t.d >= from))
  const hasFilter = Boolean(kind || cats.length || from)
  const resetFilter = () => { setKind(''); setCats([]); setFrom('') }
  const setKindFilter = k => { setKind(k); if (k !== 'keluar') setCats([]) }
  return <>
    <h1>Activity</h1>
    <div className="seg">{[['add', 'Catat', SquarePen], ['hist', 'Riwayat', History]].map(([k, l, Icon]) => <button key={k} className="btn flex items-center justify-center gap-2" aria-pressed={sub === k} onClick={() => setSub(k)}><Icon size={16} aria-hidden="true" /><span>{l}</span></button>)}</div>
    <div key={sub} className="enter">{sub === 'add' ? <div className="grid-cards catat-grid">
      <form key={round} className="card" noValidate onSubmit={add}>
        <Money label="Nominal" name="amt" error={amtErr} onInput={() => { if (amtErr) setAmtErr('') }} />
        <div className="picker-group">
          <span className="field">Jenis</span>
          <div className="type-grid" role="group" aria-label="Jenis transaksi">
            {TX_TYPES.map(([k, label, Icon, color]) => (
              <button key={k} type="button" className="type-btn" style={{ '--k': color }} aria-pressed={txType === k} onClick={() => setTxType(k)}>
                <Icon size={16} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
        {txType === 'keluar' && (
          <div className="picker-group enter">
            <span className="field">Kategori</span>
            <div className="cat-grid" role="group" aria-label="Kategori transaksi">
              {ACTIVITY_CATS.map(c => {
                const Icon = CAT_ICON[c] || Package
                return (
                  <button key={c} type="button" className="cat-card" style={{ '--k': catColor(c) }} aria-pressed={txCat === c} onClick={() => setTxCat(c)}>
                    <span className="cat-icon"><Icon size={16} aria-hidden="true" /></span>
                    <span className="cat-label">{c}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
        <Field label="Catatan (opsional)" name="note" maxLength={TEXT_MAX} placeholder={txType === 'keluar' ? 'Contoh: Kopi susu' : 'Contoh: Uang saku'} />
        <button className="btn primary mt-2">Simpan</button>
      </form>
      <Card icon={Upload} color={ACCENT.impor} title="Import CSV"><p className="muted">tanggal,jenis,kategori,nominal,keterangan. Nominal tanpa titik. Import tidak mengubah saldo.</p><input type="file" accept=".csv,text/csv" aria-label="Pilih file CSV" onChange={csv} /></Card>
    </div> : <Card>
      <div className="seg">{[['', 'Semua'], ['keluar', 'Pengeluaran'], ['masuk', 'Pemasukan']].map(([k, l]) => <button key={k || 'all'} type="button" className="btn" aria-pressed={kind === k} onClick={() => setKindFilter(k)}>{l}</button>)}</div>
      {kind === 'keluar' && (
        <div className="picker-group enter">
          <div className="flex items-center justify-between gap-2">
            <span className="field m-0">Filter kategori (pengeluaran){cats.length > 0 ? ` · ${cats.length} dipilih` : ''}</span>
            {cats.length > 0 && <button type="button" className="muted min-h-11 shrink-0 whitespace-nowrap px-2 text-xs underline" onClick={() => setCats([])}>Semua</button>}
          </div>
          <div className="cat-grid" role="group" aria-label="Filter kategori pengeluaran">
            {filterCats.map(c => {
              const Icon = CAT_ICON[c] || Package
              return (
                <button key={c} type="button" className="cat-card" style={{ '--k': catColor(c) }} aria-pressed={cats.includes(c)} onClick={() => toggleCat(c)}>
                  <span className="cat-icon"><Icon size={16} aria-hidden="true" /></span>
                  <span className="cat-label">{c}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}
      <Field label="Sejak tanggal" type="date" value={from} error={from && from > ago(0) ? 'Tanggal tidak boleh melewati hari ini.' : ''} onChange={e => setFrom(e.target.value)} />
      {hasFilter && <div className="row"><span className="muted">{list.length} transaksi</span><button type="button" className="chip" onClick={resetFilter}>Reset filter</button></div>}
      {list.length ? <div className="tx-list">{list.map(t => <Row key={t.id} t={t} onDelete={remove} />)}</div> : <p className="muted">Tidak ada transaksi.</p>}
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
    const { cards, message } = resolvePick(s, o, newId)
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
    let offlineMode = false
    if (!out) {
      try {
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ messages: history.map(({ role, content }) => ({ role, content })), state: s }),
        })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || `HTTP ${response.status}`)
        out = result
      } catch {
        offlineMode = true
        out = offline(text, s)
      }
    }
    // cuplikan before/after diambil sekarang: setelah diterapkan, check() terhadap
    // data baru akan menampilkan nilai yang sudah berubah sebagai "sebelum"
    const proposals = (out.proposals || []).map(p => {
      const v = check(s, p)
      return v.ok ? { ...p, before: v.before, after: v.after, status: 'menunggu' } : { ...p, before: '', after: '', status: 'batal', error: v.error }
    })
    setChat([...history, { role: 'assistant', content: out.reply, steps: out.steps, proposals, decision: out.decision, cached: out.cached, offline: offlineMode }]); setBusy(false)
  }
  return <>
    <div className="flex items-start justify-between"><h1>Savora AI</h1>{chat.length > 0 && <button className="chip" disabled={busy} onClick={() => setChat([])}>Hapus chat</button>}</div>
    <div className="flex flex-col gap-3" aria-live="polite">
      {!chat.length && <Card title="Savi" icon={MessageCircle} color={ACCENT.savi}>Tanyakan saldo, batas harian, atau rencana tabungan. Aku bisa menyiapkan perubahan data, dan kamu yang menyetujuinya.</Card>}
      {chat.map((m, i) => <div key={i} className={'bubble enter ' + m.role}>
        {m.steps?.map((x, j) => <div key={j} className="muted flex items-center gap-1"><Check size={14} />{x}</div>)}{m.role === 'assistant' ? m.content.split('\n').filter(Boolean).map((l, j) => { const [, head, rest] = l.match(/^(Analisis:|Saran:)?\s*(.*)$/); return <p key={j} className={head ? 'mt-2' : ''}>{head && <b className="block">{head.slice(0, -1)}</b>}{rest}</p> }) : m.content}
        {m.offline && <div className="muted">Mode lokal: server AI tidak tersedia.</div>}{m.cached && <div className="muted">Dari jawaban sebelumnya</div>}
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

export function Budget({ s, setS, go }) {
  const [view, setView] = useState('spent')
  const alloc = budgetAlloc(s)
  const save = form(f => {
    const nextAlloc = Object.fromEntries(ACTIVITY_CATS.map(c => [c, toNum(f[c])]))
    setS(p => ({ ...p, budgetAlloc: nextAlloc, budget: toLegacyBudget(nextAlloc) }))
    toast('Anggaran tersimpan.')
  })
  const suggest = () => {
    setS(p => {
      const nextAlloc = Object.fromEntries(ACTIVITY_CATS.map(c => [c, Math.round(p.monthly * BUDGET_SHARES[c])]))
      return { ...p, budgetAlloc: nextAlloc, budget: toLegacyBudget(nextAlloc) }
    })
    toast('Saran diterapkan.')
  }
  const spentItems = spentByCat(s, 30)
  const spentTotal = spentItems.reduce((a, i) => a + i.value, 0)
  const budgetItems = ACTIVITY_CATS.map(name => ({ name, value: alloc[name] || 0, color: catColor(name) })).sort((a, b) => b.value - a.value)
  const budgetTotal = budgetItems.reduce((a, i) => a + i.value, 0)
  const isSpent = view === 'spent'
  return <>
    <h1>Budget</h1>
    <Card icon={ChartPie} color={ACCENT.anggaran} title="Ringkasan anggaran" side={budgetTotal > 0 ? `Terpakai ${pct(spentTotal, budgetTotal)}` : '–'} className="donut-card">
      <div className="seg">
        {[['spent', 'Pengeluaran 30 hari'], ['budget', 'Alokasi anggaran']].map(([k, l]) => (
          <button key={k} type="button" className="btn" aria-pressed={view === k} onClick={() => setView(k)}>{l}</button>
        ))}
      </div>
      <DonutChart
        key={view}
        items={isSpent ? spentItems : budgetItems}
        totalValue={isSpent ? spentTotal : budgetTotal}
        centerLabel={isSpent ? 'Pengeluaran 30 hari' : 'Total anggaran'}
        subLabel={isSpent ? (budgetTotal ? `${pct(spentTotal, budgetTotal)} dari anggaran` : '30 hari terakhir') : `${budgetItems.filter(i => i.value > 0).length} dari ${ACTIVITY_CATS.length} kategori`}
        emptyText={isSpent ? 'Belum ada pengeluaran 30 hari terakhir.' : 'Belum ada alokasi anggaran.'}
        emptyAction={isSpent ? <button type="button" className="btn" onClick={() => go('Activity', 'add')}>Catat pengeluaran</button> : null}
      />
      <p className="muted mt-3">Ketuk potongan atau keterangan untuk melihat detail.</p>
    </Card>
    <form onSubmit={save}><div className="grid-cards">{ACTIVITY_CATS.map(c => { const u = activitySpent(s, c, 30), m = alloc[c] || 0, color = catColor(c); return (
      <Card key={c} icon={CAT_ICON[c]} color={color} title={c} side={m > 0 ? `Terpakai ${pct(u, m)}` : '–'}>
        <Bar value={u} max={m} color={color} label={c} /><p className="muted mt-1.5 mb-3">{rp(u)} dari {rp(m)}{u > m && <span className="neg">, lewat batas</span>}</p>
        <Money key={m} label={'Anggaran ' + c} name={c} value={m} /></Card>) })}</div>
      <button className="btn primary">Simpan anggaran</button></form>
    <button className="btn mt-3" onClick={suggest}>Pakai saran alokasi (contoh)</button><p className="muted mt-2">35% makan &amp; minum, 15% transport, 15% belanja, 15% tagihan, 10% hiburan, 10% lainnya.</p></>
}

export function Savings({ s, setS }) {
  const [errs, setErrs] = useState({})
  const g = s.goal, weeks = Math.ceil((new Date(g.due) - new Date(ago(0))) / 6048e5)
  const save = form(f => {
    const target = toNum(f.target), have = toNum(f.have), nextErrs = {}
    if (!target) nextErrs.target = 'Isi nominal target lebih dari 0.'
    if (!f.due) nextErrs.due = 'Isi tanggal tenggat.'
    else if (f.due < ago(0)) nextErrs.due = 'Tanggal tenggat sudah lewat.'
    if (Object.keys(nextErrs).length) return setErrs(nextErrs)
    setErrs({})
    setS(p => ({ ...p, goal: { name: cleanText(f.name) || 'Target tabungan', target, have, due: f.due } })); toast('Target tersimpan.')
  })
  return <>
    <h1>Savings Planner</h1>
    <Card><Goal g={g} /><p>{g.have >= g.target ? 'Target tercapai.' : weeks > 0 ? `Sisihkan sekitar ${rp(Math.ceil((g.target - g.have) / weeks))} per minggu.` : 'Tenggat sudah lewat.'}</p></Card>
    <form className="card" noValidate onSubmit={save}>
      <Field label="Nama target" name="name" maxLength={TEXT_MAX} defaultValue={g.name} />
      <Money label="Nominal target" name="target" value={g.target} error={errs.target} onInput={() => { if (errs.target) setErrs(e => ({ ...e, target: '' })) }} />
      <Money label="Sudah terkumpul" name="have" value={g.have} />
      <Field label="Tenggat" name="due" type="date" defaultValue={g.due} error={errs.due} onChange={() => { if (errs.due) setErrs(e => ({ ...e, due: '' })) }} /><button className="btn primary">Simpan target</button></form></>
}

export function Profile({ s, setS, close, account }) {
  const [error, setError] = useState(''), [armed, setArmed] = useState(false)
  return <>
    <div className="row"><h1>Profile</h1><button className="px-3 text-2xl" aria-label="Tutup profil" onClick={close}>×</button></div>
    {account && <Account account={account} />}
    <form className="card" noValidate onSubmit={form(f => {
      if (!f.next) return setError('Isi tanggal uang saku berikutnya.')
      if (f.next <= ago(0)) return setError('Tanggal harus setelah hari ini.')
      setError('')
      setS(p => ({ ...p, name: cleanName(f.name), next: f.next, monthly: toNum(f.monthly), saldoBase: toNum(f.saldo) === balance(p) ? p.saldoBase : { amount: toNum(f.saldo), at: new Date().toISOString() }, set: toNum(f.set) })); close(); toast('Profil tersimpan.')
    })}>
      <Field label="Nama tampilan" name="name" defaultValue={s.name} maxLength={20} /><Money label="Uang bulanan" name="monthly" value={s.monthly} /><Money label="Saldo sekarang" name="saldo" value={balance(s)} />
      <Field label="Uang saku berikutnya" name="next" type="date" defaultValue={s.next} error={error} onChange={() => { if (error) setError('') }} /><Money label="Sisihan tabungan periode ini" name="set" value={s.set} />
      <button className="btn primary">Simpan</button></form>
    <Card icon={Wallet} color={ACCENT.ewallet} title="E-wallet"><p className="muted">DANA belum tersambung. Gunakan import CSV di Activity.</p></Card>
    <Card icon={ShieldCheck} color={ACCENT.privasi} title="Privasi"><p className="muted">Data hanya tersimpan di browser ini.</p><button className="btn" onClick={() => armed ? setS(null) : setArmed(true)}>{armed ? 'Ketuk lagi untuk menghapus' : 'Hapus dan kembalikan data contoh'}</button></Card></>
}
