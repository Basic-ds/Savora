import test from 'node:test'
import assert from 'node:assert'
import { seed, ago, balance, status, activitySpent, spentByCat, budgetBase, effectiveBudgetAlloc, ACTIVITY_CATS } from './data.js'
import { normalizeAutoSave, evaluateAutoSave, applyAutoSave, applyManualSave, resolvePendingAutoSave, autoSaveAvailable } from './autosave.js'

const withAuto = (overrides = {}, extraState = {}) => {
  const s = seed()
  return {
    ...s,
    set: 100000,
    ...extraState,
    autoSave: { ...normalizeAutoSave(s), enabled: true, amount: 100000, dueDate: ago(0), dateMode: 'custom', ...overrides },
  }
}

test('normalizeAutoSave aman untuk data lama tanpa field autoSave', () => {
  const s = seed()
  delete s.autoSave
  const cfg = normalizeAutoSave(s)
  assert.equal(cfg.enabled, false)
  assert.equal(cfg.source, 'saldo')
  assert.equal(cfg.dateMode, 'next')
  assert.equal(cfg.onShortage, 'partial')
})

test('evaluateAutoSave menghormati status OFF, belum jatuh tempo, dan anti-duplikasi', () => {
  assert.equal(evaluateAutoSave(withAuto({ enabled: false }), ago(0)).action, 'none')
  assert.equal(evaluateAutoSave(withAuto({ dueDate: ago(-2) }), ago(0)).action, 'none')
  assert.equal(evaluateAutoSave(withAuto({ lastRunFor: ago(0) }), ago(0)).action, 'none')
})

test('evaluateAutoSave menjalankan penuh saat cukup dan tidak double-count batas harian', () => {
  const s = withAuto({ amount: 100000 })
  const before = status(s)
  const balBefore = balance(s)
  const spentBefore = activitySpent(s, 'Lainnya', 30)
  const ev = evaluateAutoSave(s, ago(0))
  assert.equal(ev.action, 'run')
  assert.equal(ev.amount, 100000)

  const { nextState, tx } = applyAutoSave(s, ev.amount, ev.targetDate)
  assert.ok(tx && tx.autoSave === true && tx.amt === 100000)
  assert.equal(balance(nextState), balBefore - 100000)
  assert.equal(nextState.goal.have, s.goal.have + 100000)
  // tidak double-count di batas harian dan tidak masuk pengeluaran kategori / hari ini
  assert.equal(status(nextState).free, before.free)
  assert.equal(status(nextState).limit, before.limit)
  assert.equal(status(nextState).spent, before.spent)
  assert.equal(activitySpent(nextState, 'Lainnya', 30), spentBefore)
  assert.equal(spentByCat(nextState, 30).find(i => i.name === 'Lainnya').value, spentBefore)
  // eksekusi ulang pada periode sama ditolak
  assert.equal(evaluateAutoSave(nextState, ago(0)).action, 'none')
})

test('id sisihan otomatis deterministik untuk tanggal target', () => {
  const s = withAuto()
  const first = applyAutoSave(s, 100000, ago(0)).tx
  const second = applyAutoSave(s, 100000, ago(0), new Date(Date.now() + 1000)).tx
  assert.equal(first.id, `autosave:${ago(0)}`)
  assert.equal(second.id, first.id)
})

test('kebijakan saldo kurang: partial, skip, dan ask + resolvePendingAutoSave', () => {
  const baseState = withAuto({ amount: 100000 }, { saldoBase: { amount: 50000, at: new Date().toISOString() }, tx: [], goal: { name: 'Laptop', target: 1000000, have: 200000, due: ago(-30) } })
  assert.equal(autoSaveAvailable(baseState), 50000)

  const partial = evaluateAutoSave({ ...baseState, autoSave: { ...baseState.autoSave, onShortage: 'partial' } }, ago(0))
  assert.deepEqual([partial.action, partial.amount, partial.reason], ['run', 50000, 'partial'])

  const skipped = evaluateAutoSave({ ...baseState, autoSave: { ...baseState.autoSave, onShortage: 'skip' } }, ago(0))
  assert.deepEqual([skipped.action, skipped.amount, skipped.reason], ['skip', 0, 'short'])
  const skippedState = applyAutoSave(baseState, 0, skipped.targetDate).nextState
  assert.equal(status(skippedState).free, status(baseState).free)

  const asked = evaluateAutoSave({ ...baseState, autoSave: { ...baseState.autoSave, onShortage: 'ask' } }, ago(0))
  assert.deepEqual([asked.action, asked.available], ['ask', 50000])

  const withPending = { ...baseState, autoSave: { ...baseState.autoSave, onShortage: 'ask', pending: { amount: 100000, available: 50000, targetDate: ago(0) } } }
  assert.equal(evaluateAutoSave(withPending, ago(0)).action, 'none')
  const saved = resolvePendingAutoSave(withPending, 'save')
  assert.equal(saved.tx.amt, 50000)
  assert.equal(saved.tx.periodFor, baseState.next)
  assert.equal(saved.nextState.goal.have, 250000)
  assert.equal(saved.nextState.autoSave.pending, null)
  assert.equal(saved.nextState.autoSave.lastRunFor, ago(0))
  assert.equal(status(saved.nextState).free, status(baseState).free)
})

test('nilai sumber lama selalu dinormalkan ke sisa saldo utama dan skip saat kosong', () => {
  const s = withAuto({ source: 'anggaran', amount: 500000 }, { saldoBase: { amount: 240000, at: new Date().toISOString() }, tx: [], goal: { name: 'Laptop', target: 1000000, have: 200000, due: ago(-30) } })
  assert.equal(normalizeAutoSave(s).source, 'saldo')
  assert.equal(autoSaveAvailable(s), 240000)

  const empty = withAuto({ amount: 100000 }, { saldoBase: { amount: 0, at: new Date().toISOString() }, tx: [], goal: { name: 'Laptop', target: 1000000, have: 200000, due: ago(-30) } })
  const ev = evaluateAutoSave(empty, ago(0))
  assert.deepEqual([ev.action, ev.reason], ['skip', 'empty'])
})

test('deductSet mengontrol apakah sisihan langsung memotong batas harian atau tidak', () => {
  const s = { ...seed(), set: 140000 }
  const withDeduct = status({ ...s, deductSet: true })
  const withoutDeduct = status({ ...s, deductSet: false })
  assert.equal(withoutDeduct.free - withDeduct.free, 140000)
  assert.ok(withoutDeduct.limit > withDeduct.limit)
  assert.equal(status(s).free, withDeduct.free)
})

test('applyManualSave langsung menambah terkumpul, memotong saldo, dan tidak double-count batas harian', () => {
  const s = { ...seed(), set: 100000, deductSet: true }
  const beforeBal = balance(s)
  const beforeHave = s.goal.have
  const beforeStatus = status(s)
  const beforeSpent = activitySpent(s, 'Lainnya', 30)

  const { nextState, tx } = applyManualSave(s, 100000)
  assert.ok(tx && tx.autoSave === true && tx.periodFor === s.next)
  assert.equal(balance(nextState), beforeBal - 100000)
  assert.equal(nextState.goal.have, beforeHave + 100000)
  assert.equal(status(nextState).free, beforeStatus.free)
  assert.equal(status(nextState).spent, beforeStatus.spent)
  assert.equal(activitySpent(nextState, 'Lainnya', 30), beforeSpent)
})

test('deductBudget mengurangi basis dan total anggaran sebesar sisihan tanpa double-count', () => {
  const fullAlloc = { 'Makan & Minum': 525000, Transport: 225000, Belanja: 225000, Tagihan: 225000, Hiburan: 150000, Lainnya: 150000 }
  const s = { ...seed(), monthly: 1500000, set: 100000, budgetAlloc: fullAlloc, deductBudget: true }
  const sum = obj => ACTIVITY_CATS.reduce((a, c) => a + (obj[c] || 0), 0)

  assert.equal(budgetBase(s), 1400000)
  assert.equal(sum(effectiveBudgetAlloc(s)), 1400000)
  assert.equal(budgetBase({ ...s, deductBudget: false }), 1500000)
  assert.equal(sum(effectiveBudgetAlloc({ ...s, deductBudget: false })), 1500000)

  // pada data seed (total awal 1.200.000 < 1.400.000), total anggaran tetap turun jadi 1.100.000
  const seedOn = { ...seed(), set: 100000, deductBudget: true }
  assert.equal(sum(effectiveBudgetAlloc(seedOn)), 1100000)
  assert.equal(sum(effectiveBudgetAlloc({ ...seedOn, deductBudget: false })), 1200000)

  // setelah Sisihkan sekarang dengan nominal sama, tidak terpotong ganda
  const { nextState } = applyManualSave(s, 100000)
  assert.equal(budgetBase(nextState), 1400000)
  assert.equal(sum(effectiveBudgetAlloc(nextState)), 1400000)
})
