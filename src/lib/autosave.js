import { ago, balance, hhmm } from './data.js'

export const defaultAutoSave = (s = {}) => ({
  enabled: false,
  amount: Number(s.set) || 0,
  source: 'saldo', // 'saldo' | 'anggaran'
  dateMode: 'next', // 'next' | 'custom'
  dueDate: s.next || ago(-14),
  onShortage: 'partial', // 'partial' | 'skip' | 'ask'
  lastRunFor: null,
  pending: null,
})

export function normalizeAutoSave(s = {}) {
  const base = defaultAutoSave(s)
  const raw = s.autoSave || {}
  return {
    enabled: Boolean(raw.enabled),
    amount: raw.amount !== undefined ? Math.max(0, Number(raw.amount) || 0) : base.amount,
    source: 'saldo',
    dateMode: raw.dateMode === 'custom' ? 'custom' : 'next',
    dueDate: typeof raw.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.dueDate) ? raw.dueDate : base.dueDate,
    onShortage: ['partial', 'skip', 'ask'].includes(raw.onShortage) ? raw.onShortage : 'partial',
    lastRunFor: typeof raw.lastRunFor === 'string' ? raw.lastRunFor : null,
    pending: raw.pending && typeof raw.pending === 'object' ? raw.pending : null,
  }
}

export const autoSaveTargetDate = (s, cfg = normalizeAutoSave(s)) =>
  cfg.dateMode === 'custom' && cfg.dueDate ? cfg.dueDate : s.next

export const autoSavedTotal = s =>
  (s.tx || []).filter(t => !t.deleted && t.autoSave && t.type === 'keluar').reduce((a, t) => a + t.amt, 0)

export function autoSaveAvailable(s) {
  return Math.max(0, balance(s))
}

export function evaluateAutoSave(s, today = ago(0)) {
  const cfg = normalizeAutoSave(s)
  if (!cfg.enabled) return { action: 'none' }
  const targetDate = autoSaveTargetDate(s, cfg)
  if (!targetDate || today < targetDate) return { action: 'none' }
  if (cfg.lastRunFor === targetDate) return { action: 'none' }
  if (cfg.pending?.targetDate === targetDate) return { action: 'none' }
  const planAmt = Number(cfg.amount) || Number(s.set) || 0
  if (planAmt <= 0) return { action: 'none' }
  const available = autoSaveAvailable(s, cfg)
  if (available <= 0) return { action: 'skip', amount: 0, available: 0, targetDate, reason: 'empty' }
  if (available >= planAmt) return { action: 'run', amount: planAmt, available, targetDate, reason: 'full' }
  if (cfg.onShortage === 'skip') return { action: 'skip', amount: 0, available, targetDate, reason: 'short' }
  if (cfg.onShortage === 'ask') return { action: 'ask', amount: planAmt, available, targetDate, reason: 'short' }
  return { action: 'run', amount: available, available, targetDate, reason: 'partial' }
}

const newId = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `as_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`)

export function applyAutoSave(s, amount, targetDate, now = new Date()) {
  const cfg = normalizeAutoSave(s)
  const amt = Math.max(0, Math.round(Number(amount) || 0))
  const d = new Date(now.getTime() - now.getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
  const tx = amt > 0
    ? { id: `autosave:${targetDate}`, d, time: hhmm(now), amt, type: 'keluar', cat: 'Lainnya', note: 'Sisihan tabungan otomatis', autoSave: true, periodFor: s.next || targetDate, at: now.toISOString() }
    : null
  const nextState = {
    ...s,
    tx: tx ? [...s.tx, tx] : s.tx,
    goal: tx ? { ...s.goal, have: (s.goal?.have || 0) + amt } : s.goal,
    autoSave: { ...cfg, lastRunFor: targetDate, pending: null },
  }
  return { nextState, tx }
}

export function applyManualSave(s, amount, now = new Date()) {
  const amt = Math.max(0, Math.round(Number(amount) || 0))
  if (amt <= 0) return { nextState: s, tx: null }
  const d = new Date(now.getTime() - now.getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
  const tx = {
    id: newId(),
    d,
    time: hhmm(now),
    amt,
    type: 'keluar',
    cat: 'Lainnya',
    note: 'Sisihan tabungan',
    autoSave: true,
    periodFor: s.next || d,
    at: now.toISOString(),
  }
  const nextState = {
    ...s,
    tx: [...s.tx, tx],
    goal: { ...s.goal, have: (s.goal?.have || 0) + amt },
  }
  return { nextState, tx }
}

export function resolvePendingAutoSave(s, choice, now = new Date()) {
  const cfg = normalizeAutoSave(s)
  const pending = cfg.pending
  if (!pending) return { nextState: s, tx: null }
  if (choice === 'save') {
    const avail = Math.max(0, Math.min(autoSaveAvailable(s, cfg), pending.available || 0))
    return applyAutoSave(s, avail, pending.targetDate, now)
  }
  return applyAutoSave(s, 0, pending.targetDate, now)
}
