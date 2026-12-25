import { useState } from 'react'
import { Check, X, Clock, Undo2, Plus, Pencil, Trash2, ChartPie, Target, UserRound } from 'lucide-react'
import { PROPOSAL_ACCENT } from '../lib/accent.js'
import { Tile } from './index.jsx'

const TYPE_ICON = { 'tx.add': Plus, 'tx.edit': Pencil, 'tx.delete': Trash2, 'budget.set': ChartPie, 'goal.set': Target, 'profile.set': UserRound }

const TITLES = {
  'tx.add': 'Catat transaksi',
  'tx.edit': 'Ubah transaksi',
  'tx.delete': 'Hapus transaksi',
  'budget.set': 'Atur anggaran',
  'goal.set': 'Atur target tabungan',
  'profile.set': 'Ubah profil',
}

const STATUS = {
  menunggu: { label: 'Menunggu persetujuan', icon: Clock },
  disetujui: { label: 'Disetujui', icon: Check },
  ditolak: { label: 'Ditolak', icon: X },
  batal: { label: 'Dibatalkan', icon: X },
  diurungkan: { label: 'Diurungkan', icon: Undo2 },
}

// Kartu persetujuan usulan Savi. Data hanya berubah setelah Setujui ditekan;
// props proposal membawa cuplikan before/after dari check() saat usulan diterima.
export function ProposalCard({ proposal, status, onApprove, onReject, onUndo }) {
  const [armed, setArmed] = useState(false)
  const waiting = status === 'menunggu'
  const meta = STATUS[status] || STATUS.batal
  const Icon = meta.icon
  // hanya baris yang berubah: "Target: lama → baru"
  const olds = (proposal.before || '').split('\n'), news = (proposal.after || '').split('\n')
  const paired = olds.length === news.length && news.every((l, i) => l.includes(': ') && l.split(': ')[0] === olds[i].split(': ')[0])
  const lines = paired ? news.map((l, i) => `${olds[i]} → ${l.slice(l.indexOf(': ') + 2)}`).join('\n') : null
  return (
    <section className="card tint enter" style={{ '--k': PROPOSAL_ACCENT[proposal.type] }} aria-label={`Usulan: ${TITLES[proposal.type] || proposal.type}`}>
      <div className="row">
        <h2 className="flex flex-1 items-center gap-2 font-semibold">{TYPE_ICON[proposal.type] && <Tile icon={TYPE_ICON[proposal.type]} color={PROPOSAL_ACCENT[proposal.type]} />}{TITLES[proposal.type] || proposal.type}</h2>
        <span className="muted flex items-center gap-1"><Icon size={14} aria-hidden="true" />{meta.label}</span>
      </div>
      {lines ? <p className="whitespace-pre-line">{lines}</p> : <>{proposal.before ? <p className="muted whitespace-pre-line">Sebelum: {proposal.before}</p> : null}
      <p className="whitespace-pre-line">{proposal.after || proposal.before || '(usulan perubahan data)'}</p></>}
      {proposal.error ? <p className="neg" role="alert">{proposal.error}</p> : null}
      {waiting && (
        <div className="mt-3 flex gap-2">
          <button type="button" className="btn primary" onClick={() => onApprove(proposal)}>Setujui</button>
          <button type="button" className="btn" onClick={() => onReject(proposal)}>Tolak</button>
        </div>
      )}
      {status === 'disetujui' && proposal.record && (
        <button type="button" className="btn mt-3 flex items-center justify-center gap-2" onClick={() => { if (armed) { setArmed(false); onUndo(proposal) } else setArmed(true) }} onBlur={() => setArmed(false)}>
          <Undo2 size={16} aria-hidden="true" />{armed ? 'Ketuk lagi untuk mengurungkan' : 'Urungkan perubahan ini'}
        </button>
      )}
    </section>
  )
}
