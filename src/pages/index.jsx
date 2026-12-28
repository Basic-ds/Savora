import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Check, Loader2, Send, Wallet, ShoppingBag, TrendingUp, ArrowLeftRight, ArrowDownLeft, ArrowUpRight, ChartPie, BarChart3, Target, Lightbulb, History, SquarePen, Upload, ShieldCheck, CalendarClock, MessageCircle, Package, UserRound, ChevronRight, ChevronLeft, Moon, Sun, X } from 'lucide-react'
import { direct, actions } from '../lib/tools.js'
import { toHistory } from '../lib/history.js'
import { check, apply } from '../lib/edits.js'
import { record, revert } from '../lib/undo.js'
import { ACCENT } from '../lib/accent.js'
import { Account } from '../components/Account.jsx'
import { resolvePick } from '../lib/decide.js'
import { DecisionCard } from '../components/DecisionCard.jsx'
import { ProposalCard } from '../components/ProposalCard.jsx'
import { DonutChart } from '../components/DonutChart.jsx'
import { CATS, ACTIVITY_CATS, BUDGET_SHARES, TEXT_MAX, ago, hhmm, txTime, rp, pct, toNum, total, budgetAlloc, toLegacyBudget, budgetSavings, budgetBase, effectiveBudgetAlloc, activitySpent, spentByCat, catColor, status, parseCSV, balance, cleanName, cleanText } from '../lib/data.js'
import { normalizeAutoSave, autoSaveAvailable, autoSaveTargetDate, resolvePendingAutoSave, applyManualSave } from '../lib/autosave.js'
import { Card, Money, Field, Bar, Row, CAT_ICON } from '../components/index.jsx'
import { apiUrl } from '../lib/api.js'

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
  const sideLabel = late ? '–' : isOver ? 'Lewat batas' : (limit > 0 ? `Terpakai ${pct(spent, limit)}` : '–')

  return (
    <Card icon={CalendarClock} color={accent} title="Batas harian" side={<span className={'daily-limit-status' + (isOver ? ' is-over' : '')}>{sideLabel}</span>}>
      {late ? (
        <>
          <p className="muted">Perbarui tanggal uang saku di Budget untuk menghitung batas harian.</p>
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
            <div className={'daily-bar' + (isOver ? ' is-over' : '')}>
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
  const alloc = effectiveBudgetAlloc(s)
  const n = status(s), left = n.limit - n.spent, used = ACTIVITY_CATS.reduce((a, c) => a + activitySpent(s, c, 30), 0), max = ACTIVITY_CATS.reduce((a, c) => a + alloc[c], 0)
  const greeting = `Halo, ${cleanName(s.name)}`
  const monthLabel = new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
  return <>
    <div className="page-head">
      <p className="page-kicker">{greeting}</p>
      <h1>Ringkasan {monthLabel}</h1>
    </div>
    <div className="grid-cards">
      <section className="card hero">
        <span className="hero-label">Total saldo</span>
        <div className="hero-val">{rp(balance(s))}</div>
        <div className="hero-meta">
          <span className="hero-status">
            {n.late
              ? 'Perbarui tanggal uang saku di Budget'
              : left < 0
                ? <>Lewat batas hari ini · <b>{rp(-left)}</b></>
                : <>Aman hari ini · <b>{rp(left)}</b></>
            }
          </span>
          {!n.late && <span className="hero-days">{n.days} hari lagi</span>}
        </div>
        {n.short > 0 && <div className="hero-short">Kekurangan periode ini · <b>{rp(n.short)}</b></div>}
      </section>
      <DailyLimit n={n} />
      <BudgetSummary used={used} max={max} />
      <GoalCard g={s.goal} onEdit={() => go('Budget', 'savings')} />
      <Card icon={History} color={ACCENT.riwayat} title="Transaksi terbaru"><div className="tx-list">{sorted(s).slice(0, 3).map(t => <Row key={t.id} t={t} />)}</div><button className="btn mt-2" onClick={() => go('Activity', 'hist')}>Lihat semua</button></Card>
      <Card icon={Lightbulb} color={ACCENT.insight} title="AI Financial Insight">{insight(s)}</Card>
    </div></>
}

export function Activity({ s, setS, sub, setSub }) {
  const [kind, setKind] = useState(''), [cats, setCats] = useState([]), [from, setFrom] = useState(''), [round, setRound] = useState(0)
  const [txType, setTxType] = useState('keluar'), [txCat, setTxCat] = useState(ACTIVITY_CATS[0]), [amtErr, setAmtErr] = useState('')
  const add = form(f => {
    const now = new Date()
    const t = { id: crypto.randomUUID(), d: ago(0), time: hhmm(now), amt: toNum(f.amt), cat: txType === 'keluar' ? txCat : 'Lainnya', note: cleanText(f.note), type: txType, at: now.toISOString() }
    if (!t.amt) return setAmtErr('Isi nominal lebih dari 0.')
    setAmtErr('')
    setS(p => ({ ...p, tx: [...p.tx, t] })); setRound(r => r + 1); setTxType('keluar'); setTxCat(ACTIVITY_CATS[0]); toast('Transaksi tersimpan.')
  })
  const remove = t => {
    setS(p => ({
      ...p,
      tx: p.tx.filter(x => x.id !== t.id),
      ...(t.autoSave && t.type === 'keluar' ? { goal: { ...p.goal, have: Math.max(0, p.goal.have - t.amt) } } : {}),
    }))
    toast('Transaksi dihapus.', {
      duration: 6000,
      action: {
        label: 'Urungkan',
        onClick: () => setS(p => ({
          ...p,
          tx: [...p.tx, t],
          ...(t.autoSave && t.type === 'keluar' ? { goal: { ...p.goal, have: p.goal.have + t.amt } } : {}),
        })),
      },
    })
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
  const setKindFilter = k => {
    const next = kind === k ? '' : k
    setKind(next)
    if (next !== 'keluar') setCats([])
  }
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
      <div className="seg" role="group" aria-label="Filter jenis transaksi">{[['keluar', 'Pengeluaran'], ['masuk', 'Pemasukan']].map(([k, l]) => <button key={k} type="button" className="btn" aria-pressed={kind === k} onClick={() => setKindFilter(k)}>{l}</button>)}</div>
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
  const [progress, setProgress] = useState([])
  const [elapsed, setElapsed] = useState(0)
  const progressRef = useRef(null)
  const decided = useRef(new Set())
  useEffect(() => {
    if (!busy) { setElapsed(0); return }
    const id = setInterval(() => setElapsed(t => t + 1), 1000)
    return () => clearInterval(id)
  }, [busy])
  useEffect(() => {
    if (busy) progressRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [busy, progress.length])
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
    setChat(history); setBusy(true); setProgress(['Menghubungi Savi…'])
    const pushStep = label => {
      if (!label) return
      setProgress(prev => prev.at(-1) === label ? prev : [...prev, label])
    }
    const pending = chat.at(-1)?.proposals?.some(p => p.status === 'menunggu')
    let out = pending && /^(update|terapkan|oke|ok|gas|iya|ya)\W*$/i.test(text.trim()) ? { reply: 'Tekan Setujui pada kartu di atas untuk menerapkan.' } : direct(text, s)
    if (!out) {
      try {
        const res = await fetch(apiUrl('/api/chat'), {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/x-ndjson' },
          body: JSON.stringify({ stream: true, messages: toHistory(history), state: { ...s, today: ago(0) } }),
        })
        const ctype = res.headers.get('content-type') || ''
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          throw new Error(data.error || 'Gagal menghubungi asisten AI.')
        }
        if (ctype.includes('application/x-ndjson') && res.body) {
          const reader = res.body.getReader()
          const decoder = new TextDecoder()
          let buf = ''
          while (true) {
            const { value, done } = await reader.read()
            if (done) break
            buf += decoder.decode(value, { stream: true })
            const lines = buf.split('\n')
            buf = lines.pop() || ''
            for (const line of lines) {
              if (!line.trim()) continue
              const evt = JSON.parse(line)
              if (evt.type === 'progress') pushStep(evt.label)
              else if (evt.type === 'result') out = evt.data
              else if (evt.type === 'error') throw new Error(evt.error || 'Gagal menghubungi asisten AI.')
            }
          }
          if (buf.trim()) {
            const evt = JSON.parse(buf)
            if (evt.type === 'result') out = evt.data
            else if (evt.type === 'error') throw new Error(evt.error || 'Gagal menghubungi asisten AI.')
          }
          if (!out) throw new Error('Respon AI tidak lengkap. Coba lagi sebentar.')
        } else {
          out = await res.json().catch(() => ({}))
        }
      } catch (err) {
        toast.error(err.message || 'Gagal menghubungi asisten AI.')
        setChat([...history, { role: 'assistant', content: err.message || 'Gagal menghubungi asisten AI. Coba lagi sebentar.' }])
        setBusy(false); setProgress([])
        return
      }
    }
    // cuplikan before/after diambil sekarang: setelah diterapkan, check() terhadap
    // data baru akan menampilkan nilai yang sudah berubah sebagai "sebelum"
    const proposals = (out.proposals || []).map(p => {
      const v = check(s, p)
      return v.ok ? { ...p, before: v.before, after: v.after, status: 'menunggu' } : { ...p, before: '', after: '', status: 'batal', error: v.error }
    })
    setChat([...history, { role: 'assistant', content: out.reply, steps: out.steps, proposals, decision: out.decision, cached: out.cached }])
    setBusy(false); setProgress([])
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
        {m.role === 'assistant' && i === chat.length - 1 && <div className="mt-2 flex flex-wrap gap-2">{actions(s).map(a => <button key={a.label} className="chip" onClick={() => go(a.tab, a.view)}>{a.label}</button>)}</div>}</div>)}
      {busy && (
        <div ref={progressRef} className="bubble assistant ai-progress enter" role="status" aria-live="polite" aria-label="Progres Savi">
          <div className="ai-progress-head">
            <span>Progres Savi · Langkah {Math.max(1, progress.length)}</span>
            <span className="muted">{elapsed} dtk</span>
          </div>
          {progress.map((step, idx) => {
            const active = idx === progress.length - 1
            return (
              <div key={`${idx}-${step}`} className={'ai-progress-step' + (active ? ' is-active' : '')}>
                {active ? <Loader2 size={14} className="animate-spin shrink-0" aria-hidden="true" /> : <Check size={14} className="shrink-0" aria-hidden="true" />}
                <span>{step}</span>
              </div>
            )
          })}
          <div className="ai-progress-bar" aria-hidden="true"><div className="skel ai-progress-fill" /></div>
        </div>
      )}
    </div>
    <div className="my-3 flex flex-wrap gap-2">{[[Wallet, 'Cukupkah uangku?'], [ShoppingBag, 'Mau beli sepatu 300 ribu'], [TrendingUp, 'Apa pola belanjaku?']].map(([I, q]) => <button key={q} className="chip" onClick={() => send(q)}><I size={16} />{q}</button>)}</div>
    <form className="flex gap-2" onSubmit={form((f, el) => { send(f.q); el.reset() })}><input name="q" enterKeyHint="send" autoComplete="off" aria-label="Pesan" placeholder="Tanya Savi" maxLength={500} /><button className="primary mt-1 rounded-xl px-4" aria-label="Kirim"><Send size={18} /></button></form>
    <div className="grid-cards mt-4">
      <Card title="Allowance Survival Planner" icon={CalendarClock} color={ACCENT.survival}>{status(s).late ? 'Perbarui tanggal uang saku di Budget dulu.' : `Belanja maksimal ${rp(status(s).limit)} per hari agar cukup ${status(s).days} hari.`}</Card>
      <Card title="Pola belanja" icon={ChartPie} color={ACCENT.pola}>{insight(s)}</Card>
    </div>
  </>
}

function SavingsPlanner({ s, setS }) {
  const cfg = normalizeAutoSave(s)
  const [errs, setErrs] = useState({})
  const [deductBudget, setDeductBudget] = useState(s.deductSet !== false)
  const [autoOn, setAutoOn] = useState(cfg.enabled)
  const [dateMode, setDateMode] = useState(cfg.dateMode)
  const [dueDate, setDueDate] = useState(cfg.dueDate)
  const [onShortage, setOnShortage] = useState(cfg.onShortage)
  const [planSet, setPlanSet] = useState(s.set || 0)
  const g = s.goal, weeks = Math.ceil((new Date(g.due) - new Date(ago(0))) / 6048e5)
  const previewCfg = { ...cfg, enabled: autoOn, amount: toNum(planSet), source: 'saldo', dateMode, dueDate, onShortage }
  const previewAvail = autoSaveAvailable(s, previewCfg)
  const previewDate = autoSaveTargetDate(s, previewCfg)
  const save = form(f => {
    const target = toNum(f.target), have = toNum(f.have), setAmt = toNum(f.set), nextErrs = {}
    if (!target) nextErrs.target = 'Isi nominal target lebih dari 0.'
    if (!f.due) nextErrs.due = 'Isi tanggal tenggat.'
    else if (f.due < ago(0)) nextErrs.due = 'Tanggal tenggat sudah lewat.'
    if (autoOn && dateMode === 'custom' && !f.autoDue) nextErrs.autoDue = 'Pilih batas tanggal sisihan otomatis.'
    if (Object.keys(nextErrs).length) return setErrs(nextErrs)
    setErrs({})
    const nextDue = dateMode === 'custom' ? f.autoDue : (s.next || dueDate)
    setDueDate(nextDue)
    setPlanSet(setAmt)
    setS(p => {
      const curCfg = normalizeAutoSave(p)
      const nextTarget = dateMode === 'custom' ? nextDue : p.next
      const keepLastRun = curCfg.lastRunFor === nextTarget ? curCfg.lastRunFor : null
      return {
        ...p,
        set: setAmt,
        deductSet: deductBudget,
        goal: { name: cleanText(f.name) || 'Target tabungan', target, have, due: f.due },
        autoSave: {
          ...curCfg,
          enabled: autoOn,
          amount: setAmt,
          source: 'saldo',
          dateMode,
          dueDate: nextDue,
          onShortage,
          lastRunFor: autoOn ? keepLastRun : null,
          pending: autoOn ? curCfg.pending : null,
        },
      }
    })
    toast('Rencana tabungan tersimpan.')
  })
  const handlePending = choice => {
    const { nextState, tx } = resolvePendingAutoSave(s, choice)
    setS(nextState)
    if (tx) {
      const targetDate = nextState.autoSave.lastRunFor
      toast(`Sisihan otomatis ${rp(tx.amt)} dipindahkan ke tabungan.`, {
        duration: 6000,
        action: {
          label: 'Urungkan',
          onClick: () => setS(p => ({
            ...p,
            tx: p.tx.filter(t => t.id !== tx.id),
            goal: { ...p.goal, have: Math.max(0, p.goal.have - tx.amt) },
            autoSave: { ...normalizeAutoSave(p), lastRunFor: targetDate, pending: null },
          })),
        },
      })
    } else {
      toast('Sisihan periode ini dilewati.')
    }
  }
  const saveNow = () => {
    const amt = toNum(planSet)
    const avail = Math.max(0, balance(s))
    if (!amt) return setErrs(e => ({ ...e, set: 'Isi nominal sisihan lebih dari 0.' }))
    if (amt > avail) return setErrs(e => ({ ...e, set: `Saldo tidak cukup (sisa ${rp(avail)}).` }))
    setErrs(e => ({ ...e, set: '' }))
    const { nextState, tx } = applyManualSave(s, amt)
    if (!tx) return
    setS(nextState)
    toast(`${rp(tx.amt)} dipindahkan ke tabungan.`, {
      duration: 6000,
      action: {
        label: 'Urungkan',
        onClick: () => setS(p => ({
          ...p,
          tx: p.tx.filter(t => t.id !== tx.id),
          goal: { ...p.goal, have: Math.max(0, p.goal.have - tx.amt) },
        })),
      },
    })
  }
  const pending = cfg.pending
  return <>
    {pending && (
      <Card icon={Target} color={ACCENT.survival} title="Konfirmasi sisihan otomatis">
        <p className="muted">
          Dana tersedia {rp(pending.available)} kurang dari target sisihan {rp(pending.amount)} pada {pending.targetDate}.
        </p>
        <div className="mt-3 flex gap-2">
          <button type="button" className="btn primary" onClick={() => handlePending('save')}>Sisihkan {rp(pending.available)}</button>
          <button type="button" className="btn" onClick={() => handlePending('skip')}>Lewati</button>
        </div>
      </Card>
    )}
    <Card icon={Target} color={ACCENT.target} title="Savings Planner">
      <Goal g={g} />
      <p className="mt-2">{g.have >= g.target ? 'Target tercapai.' : weeks > 0 ? `Sisihkan sekitar ${rp(Math.ceil((g.target - g.have) / weeks))} per minggu.` : 'Tenggat sudah lewat.'}</p>
    </Card>
    <form className="card" noValidate onSubmit={save}>
      <Field label="Nama target" name="name" maxLength={TEXT_MAX} defaultValue={g.name} />
      <Money key={`gt-${g.target}`} label="Nominal target" name="target" value={g.target} error={errs.target} onInput={() => { if (errs.target) setErrs(e => ({ ...e, target: '' })) }} />
      <Money key={`gh-${g.have}`} label="Sudah terkumpul" name="have" value={g.have} />
      <Field key={`gd-${g.due}`} label="Tenggat" name="due" type="date" defaultValue={g.due} error={errs.due} onChange={() => { if (errs.due) setErrs(e => ({ ...e, due: '' })) }} />
      <Money key={`t-${s.set}`} label="Sisihan tabungan periode ini" name="set" value={s.set} error={errs.set} onInput={e => { setPlanSet(toNum(e.target.value)); if (errs.set) setErrs(x => ({ ...x, set: '' })) }} />
      <p className="muted mb-3 -mt-2">
        {deductBudget
          ? 'Nominal ini langsung mengurangi batas belanja harian selama periode berjalan.'
          : 'Batas belanja harian tidak dipotong sekarang; saldo tetap penuh selama periode berjalan.'}
      </p>
      <button type="button" className="btn mb-3" style={{ '--k': ACCENT.target }} onClick={saveNow}>
        {toNum(planSet) > 0 ? `Sisihkan sekarang (${rp(toNum(planSet))})` : 'Sisihkan sekarang'}
      </button>

      <div className="autosave-section" style={{ '--k': ACCENT.target }}>
        <button
          type="button"
          className="switch-row"
          role="switch"
          aria-checked={deductBudget}
          onClick={() => setDeductBudget(v => !v)}
        >
          <span className="switch-body">
            <span className="switch-title">Langsung potong batas harian</span>
            <span className="switch-sub">{deductBudget ? 'Aktif — cadangan langsung memotong batas harian' : 'Nonaktif — batas harian tidak ikut terpotong'}</span>
          </span>
          <span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span>
        </button>
      </div>

      <div className="autosave-section" style={{ '--k': ACCENT.target }}>
        <button
          type="button"
          className="switch-row"
          role="switch"
          aria-checked={autoOn}
          onClick={() => setAutoOn(v => !v)}
        >
          <span className="switch-body">
            <span className="switch-title">Sisihan otomatis</span>
            <span className="switch-sub">{autoOn ? 'Aktif — pindah otomatis jika ada sisa' : 'Nonaktif — hanya cadangan batas harian'}</span>
          </span>
          <span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span>
        </button>

        {autoOn && (
          <div className="enter mt-3">
            <div className="picker-group">
              <span className="field">Batas tanggal</span>
              <div className="seg mb-0" role="group" aria-label="Pilih batas tanggal sisihan otomatis">
                {[['next', 'Uang saku berikut'], ['custom', 'Tanggal khusus']].map(([k, l]) => (
                  <button key={k} type="button" className="btn" aria-pressed={dateMode === k} onClick={() => setDateMode(k)}>{l}</button>
                ))}
              </div>
            </div>
            {dateMode === 'custom' ? (
              <Field
                label="Tanggal eksekusi"
                name="autoDue"
                type="date"
                defaultValue={dueDate}
                error={errs.autoDue}
                onChange={e => { setDueDate(e.target.value); if (errs.autoDue) setErrs(x => ({ ...x, autoDue: '' })) }}
              />
            ) : (
              <p className="muted -mt-1 mb-3">Mengikuti tanggal uang saku berikutnya: <b>{s.next || 'belum diatur'}</b></p>
            )}
            <label className="field">
              Jika sisa uang kurang
              <select name="onShortage" value={onShortage} onChange={e => setOnShortage(e.target.value)}>
                <option value="partial">Sisihkan seluruh sisa yang ada</option>
                <option value="skip">Lewati periode ini &amp; beri tahu</option>
                <option value="ask">Tanyakan konfirmasi dulu</option>
              </select>
            </label>
            <div className="autosave-preview">
              <div className="autosave-preview-lines">
                <span>Sisa saldo tersedia: <b>{rp(previewAvail)}</b></span>
                {previewDate && <span>Jadwal: <b>{previewDate}</b></span>}
              </div>
              {toNum(planSet) > 0 && previewAvail < toNum(planSet) && (
                <div className="muted mt-1">Kurang {rp(toNum(planSet) - previewAvail)} dari nominal rencana {rp(toNum(planSet))}.</div>
              )}
            </div>
          </div>
        )}
      </div>

      <button className="btn primary mt-2">Simpan tabungan</button>
    </form>
  </>
}

export function Budget({ s, setS, sub, setSub }) {
  const view = sub === 'savings' ? 'savings' : sub === 'categories' ? 'categories' : 'budget'
  const [nextErr, setNextErr] = useState('')
  const rawAlloc = budgetAlloc(s)
  const alloc = effectiveBudgetAlloc(s)
  const savAmt = budgetSavings(s)
  const rawBudgetTotal = ACTIVITY_CATS.reduce((a, c) => a + (rawAlloc[c] || 0), 0)
  const deductOn = Boolean(s.deductBudget)
  const toggleDeductBudget = () => setS(p => ({ ...p, deductBudget: !p.deductBudget }))
  const saveFinance = form(f => {
    if (!f.next) return setNextErr('Isi tanggal uang saku berikutnya.')
    if (f.next <= ago(0)) return setNextErr('Tanggal harus setelah hari ini.')
    setNextErr('')
    setS(p => ({
      ...p,
      monthly: toNum(f.monthly),
      saldoBase: toNum(f.saldo) === balance(p) ? p.saldoBase : { amount: toNum(f.saldo), at: new Date().toISOString() },
      next: f.next,
    }))
    toast('Pengaturan keuangan tersimpan.')
  })
  const save = form(f => {
    const nextAlloc = Object.fromEntries(ACTIVITY_CATS.map(c => [c, toNum(f[c])]))
    setS(p => ({ ...p, budgetAlloc: nextAlloc, budget: toLegacyBudget(nextAlloc) }))
    toast('Anggaran tersimpan.')
  })
  const suggest = () => {
    setS(p => {
      const base = Number(p.monthly) || 0
      const nextAlloc = {}
      let remaining = base
      ACTIVITY_CATS.forEach((c, idx) => {
        const val = idx === ACTIVITY_CATS.length - 1 ? remaining : Math.round(base * BUDGET_SHARES[c])
        nextAlloc[c] = Math.max(0, val)
        remaining -= nextAlloc[c]
      })
      return { ...p, budgetAlloc: nextAlloc, budget: toLegacyBudget(nextAlloc) }
    })
    toast('Saran diterapkan.')
  }
  const budgetItems = ACTIVITY_CATS.map(name => ({ name, value: alloc[name] || 0, color: catColor(name) })).sort((a, b) => b.value - a.value)
  const budgetTotal = budgetItems.reduce((a, i) => a + i.value, 0)
  const filledCats = budgetItems.filter(i => i.value > 0).length
  const spentTotal = spentByCat(s, 30).reduce((a, i) => a + i.value, 0)
  const allocBase = budgetBase(s)
  return <>
    <h1>Budget</h1>
    <div className="seg" role="group" aria-label="Pilih bagian Budget">
      {[['budget', 'Anggaran', ChartPie], ['savings', 'Tabungan', Target]].map(([k, l, Icon]) => (
        <button key={k} type="button" className="btn flex items-center justify-center gap-2" aria-pressed={k === 'savings' ? view === 'savings' : view !== 'savings'} onClick={() => setSub(k)}>
          <Icon size={16} aria-hidden="true" /><span>{l}</span>
        </button>
      ))}
    </div>
    <div key={view} className="enter">
      {view === 'savings' ? <SavingsPlanner s={s} setS={setS} /> : view === 'categories' ? <>
        <div className="dialog-head">
          <button type="button" className="dialog-icon-btn dialog-back-btn" aria-label="Kembali ke Anggaran" onClick={() => setSub('budget')}>
            <ChevronLeft size={22} aria-hidden="true" />
          </button>
          <h1>Batas anggaran per kategori</h1>
        </div>
        <form onSubmit={save}>
          <div className="grid-cards">
            {ACTIVITY_CATS.map(c => {
              const u = activitySpent(s, c, 30), m = alloc[c] || 0, rawM = rawAlloc[c] || 0, color = catColor(c)
              return (
                <Card key={c} icon={CAT_ICON[c]} color={color} title={c} side={m > 0 ? `Terpakai ${pct(u, m)}` : '–'}>
                  <Bar value={u} max={m} color={color} label={c} />
                  <p className="muted mt-1.5 mb-3">{rp(u)} dari {rp(m)}{u > m && <span className="neg">, lewat batas</span>}</p>
                  <Money key={rawM} label={'Anggaran ' + c} name={c} value={rawM} />
                </Card>
              )
            })}
          </div>
          {deductOn && savAmt > 0 && (
            <p className="muted mb-3">
              Total alokasi: <b>{rp(rawBudgetTotal)}</b> − sisihan <b>{rp(savAmt)}</b> = <b>{rp(budgetTotal)}</b>.
            </p>
          )}
          <button className="btn primary">Simpan anggaran</button>
        </form>
        <button type="button" className="btn mt-3" onClick={suggest}>Pakai saran alokasi (contoh)</button>
        <p className="muted mt-2">
          35% makan &amp; minum, 15% transport, 15% belanja, 15% tagihan, 10% hiburan, 10% lainnya.
          {deductOn && savAmt > 0 && <> Setelah dipotong sisihan: <b>{rp(allocBase)}</b>.</>}
        </p>
      </> : <>
        <Card icon={Wallet} color={ACCENT.pengaturan} title="Pengaturan keuangan">
          <form noValidate onSubmit={saveFinance}>
            <Money key={`m-${s.monthly}`} label="Uang bulanan" name="monthly" value={s.monthly} />
            <Money key={`s-${balance(s)}`} label="Saldo sekarang" name="saldo" value={balance(s)} />
            <Field key={`n-${s.next}`} label="Uang saku berikutnya" name="next" type="date" defaultValue={s.next} error={nextErr} onChange={() => { if (nextErr) setNextErr('') }} />
            <div className="autosave-section" style={{ '--k': ACCENT.pengaturan }}>
              <button
                type="button"
                className="switch-row"
                role="switch"
                aria-checked={deductOn}
                onClick={toggleDeductBudget}
              >
                <span className="switch-body">
                  <span className="switch-title">Potong anggaran dengan sisihan</span>
                  <span className="switch-sub">
                    {deductOn
                      ? savAmt > 0
                        ? `Aktif — total anggaran ${rp(budgetTotal)} (${rp(rawBudgetTotal)} − ${rp(savAmt)})`
                        : 'Aktif — belum ada sisihan tabungan periode ini'
                      : 'Nonaktif — anggaran memakai alokasi penuh'}
                  </span>
                </span>
                <span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span>
              </button>
            </div>
            <button className="btn primary mt-3">Simpan pengaturan</button>
          </form>
        </Card>
        <Card icon={ChartPie} color={ACCENT.anggaran} title="Pengaturan anggaran" side={budgetTotal > 0 ? `Terpakai ${pct(spentTotal, budgetTotal)}` : '–'} className="donut-card">
          <DonutChart
            items={budgetItems}
            totalValue={budgetTotal}
            centerLabel="Total anggaran"
            subLabel={deductOn && savAmt > 0 ? `Dikurangi sisihan ${rp(savAmt)}` : `${filledCats} dari ${ACTIVITY_CATS.length} kategori`}
            emptyText="Belum ada alokasi anggaran."
          />
          <p className="muted mt-3">Ketuk potongan atau keterangan untuk melihat detail.</p>
          <button type="button" className="submenu-row" onClick={() => setSub('categories')}>
            <span className="settings-link-body">
              <span className="settings-link-title">Anggaran per kategori</span>
              <span className="settings-link-sub">{filledCats} dari {ACTIVITY_CATS.length} kategori · Total {rp(budgetTotal)}</span>
            </span>
            <ChevronRight size={18} className="settings-chevron" aria-hidden="true" />
          </button>
        </Card>
      </>}
    </div>
  </>
}

export function Analisis({ s, go }) {
  const income = total(s, 'masuk', 30)
  const expense = total(s, 'keluar', 30)
  const net = income - expense
  const alloc = effectiveBudgetAlloc(s)
  const spentItems = spentByCat(s, 30)
  const spentTotal = spentItems.reduce((a, i) => a + i.value, 0)
  const budgetTotal = ACTIVITY_CATS.reduce((a, c) => a + (alloc[c] || 0), 0)
  const flowSum = income + expense
  const inPct = flowSum > 0 ? Math.round((income / flowSum) * 100) : 0
  const outPct = flowSum > 0 ? 100 - inPct : 0
  return <>
    <h1>Analisis</h1>
    <Card icon={ArrowLeftRight} color={ACCENT.arus} title="Arus uang" side="30 hari">
      {flowSum > 0 && (
        <div className="flow-bar" role="img" aria-label={`Pemasukan ${inPct} persen, pengeluaran ${outPct} persen dalam 30 hari`}>
          {inPct > 0 && <div className="flow-seg in" style={{ width: `${inPct}%` }} />}
          {outPct > 0 && <div className="flow-seg out" style={{ width: `${outPct}%` }} />}
        </div>
      )}
      <div className="tx-list">
        <div className="row"><span>Pemasukan 30 hari</span><b className="pos">{rp(income)}</b></div>
        <div className="row"><span>Pengeluaran 30 hari</span><b className="neg">{rp(expense)}</b></div>
        <div className="row"><span>Selisih bersih</span><b className={net >= 0 ? 'pos' : 'neg'}>{net > 0 ? '+' : ''}{rp(net)}</b></div>
      </div>
    </Card>
    <Card icon={BarChart3} color={ACCENT.pengeluaran} title="Pengeluaran 30 hari" side={budgetTotal > 0 ? `${pct(spentTotal, budgetTotal)} anggaran` : '30 hari'} className="donut-card">
      <DonutChart
        items={spentItems}
        totalValue={spentTotal}
        centerLabel="Pengeluaran 30 hari"
        subLabel={budgetTotal ? `${pct(spentTotal, budgetTotal)} dari anggaran` : '30 hari terakhir'}
        emptyText="Belum ada pengeluaran 30 hari terakhir."
        emptyAction={<button type="button" className="btn" onClick={() => go('Activity', 'add')}>Catat pengeluaran</button>}
      />
      <p className="muted mt-3">Ketuk potongan atau keterangan untuk melihat detail.</p>
    </Card>
  </>
}

export function Settings({ s, setS, theme, setTheme, openProfile, close }) {
  const [armed, setArmed] = useState(false)
  return <>
    <div className="dialog-head">
      <h1>Settings</h1>
      <button type="button" className="dialog-icon-btn" aria-label="Tutup Settings" onClick={close}><X size={20} aria-hidden="true" /></button>
    </div>
    <button type="button" className="card tint settings-link" style={{ '--k': ACCENT.profil }} onClick={() => { setArmed(false); openProfile() }}>
      <span className="tile"><UserRound size={18} aria-hidden="true" /></span>
      <span className="settings-link-body">
        <span className="settings-link-title">Profil</span>
        <span className="settings-link-sub">{s.name}</span>
      </span>
      <ChevronRight size={18} className="settings-chevron" aria-hidden="true" />
    </button>
    <Card icon={theme === 'dark' ? Moon : Sun} color={ACCENT.tema} title="Tema">
      <p className="muted">Pilih tampilan aplikasi.</p>
      <div className="seg mt-3 mb-0" role="group" aria-label="Pilih tema">
        <button type="button" className="btn" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}><Sun size={16} aria-hidden="true" />Terang</button>
        <button type="button" className="btn" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}><Moon size={16} aria-hidden="true" />Gelap</button>
      </div>
    </Card>
    <Card icon={Wallet} color={ACCENT.ewallet} title="E-wallet"><p className="muted">DANA belum tersambung. Gunakan import CSV di Activity.</p></Card>
    <Card icon={ShieldCheck} color={ACCENT.privasi} title="Privasi"><p className="muted">Data hanya tersimpan di browser ini.</p><button type="button" className="btn mt-3" onClick={() => armed ? setS(null) : setArmed(true)} onBlur={() => setArmed(false)}>{armed ? 'Ketuk lagi untuk menghapus' : 'Hapus dan kembalikan data contoh'}</button></Card>
  </>
}

export function Profile({ s, setS, back, close, account }) {
  return <>
    <div className="dialog-head">
      <button type="button" className="dialog-icon-btn dialog-back-btn" aria-label="Kembali ke Settings" onClick={back}><ChevronLeft size={20} aria-hidden="true" /></button>
      <h1>Profil</h1>
      <button type="button" className="dialog-icon-btn" aria-label="Tutup Settings" onClick={close}><X size={20} aria-hidden="true" /></button>
    </div>
    {account && <Account account={account} />}
    <form className="card" noValidate onSubmit={form(f => {
      setS(p => ({ ...p, name: cleanName(f.name) }))
      back()
      toast('Profil tersimpan.')
    })}>
      <Field key={s.name} label="Nama tampilan" name="name" defaultValue={s.name} maxLength={20} />
      <button className="btn primary mt-2">Simpan</button>
    </form>
  </>
}
