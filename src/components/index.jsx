import { useRef, useState } from 'react'
import { Car, BookOpen, ShoppingCart, ReceiptText, FerrisWheel, Package, ArrowDownLeft } from 'lucide-react'
import { money, toNum, words, rp, catColor, txTime } from '../lib/data.js'
import { saviSVG } from '../lib/savi.js'

const BurgerDrink = ({ size = 18, ...props }) => (
  <svg width={Math.round(size * 1.25)} height={size} viewBox="0 0 30 24" fill="none" stroke="currentColor" strokeWidth="1.95" strokeLinecap="round" strokeLinejoin="round" {...props}>
    {/* Burger (left) */}
    <path d="M3 12.2a5 4.2 0 0 1 10 0Z" />
    <path d="M2 15.7h12" />
    <path d="M3 18.8c0 .8.6 1.4 1.5 1.4h7c.9 0 1.5-.6 1.5-1.4" />
    {/* Drink cup (right) */}
    <path d="M22.8 8.4 24.1 3.6h2.4" />
    <path d="M18 8.4h10" />
    <path d="M19.1 8.4 20.2 18.9a1.4 1.4 0 0 0 1.4 1.3h2.8a1.4 1.4 0 0 0 1.4-1.3l1.1-10.5" />
    <path d="M19.8 14a3.2 3.2 0 0 1 3.2 0 3.2 3.2 0 0 0 3.2 0" />
  </svg>
)

export const Savi = ({ mood }) => <span key={mood} className="savi fade" dangerouslySetInnerHTML={{ __html: saviSVG(mood) }} />
export const Tile = ({ icon: I, color = 'var(--mut)' }) => <span className="tile" style={{ '--k': color }}><I size={18} aria-hidden="true" /></span>
export const CAT_ICON = {
  'Makan & Minum': BurgerDrink,
  Makan: BurgerDrink,
  Transport: Car,
  Belanja: ShoppingCart,
  Tagihan: ReceiptText,
  Kuliah: BookOpen,
  Hiburan: FerrisWheel,
  Lainnya: Package,
}
export const Card = ({ title, side, icon, color, className = '', children }) => (
  <section className={'card ' + (color ? 'tint ' : '') + className} style={color ? { '--k': color } : undefined}>
    {title && <div className="row"><h2 className="flex flex-1 min-w-0 items-center gap-2 font-medium">{icon && <Tile icon={icon} color={color} />}<span className="min-w-0 break-words">{title}</span></h2>{side && <b className="shrink-0 whitespace-nowrap text-sm">{side}</b>}</div>}
    {children}
  </section>
)
export function Money({ label, name, value = '', error = '', onInput }) {
  const [hint, setHint] = useState(words(toNum(value)))
  const [warn, setWarn] = useState('')
  const keepWarn = useRef('')
  const handleBeforeInput = e => {
    const data = e.data ?? e.nativeEvent?.data
    const inputType = e.nativeEvent?.inputType || e.inputType || ''
    if (!data || inputType.startsWith('delete')) return
    if (/\D/.test(data)) {
      e.preventDefault()
      setWarn('Hanya angka yang diperbolehkan.')
      return
    }
    const el = e.target
    const s = el.selectionStart ?? el.value.length, end = el.selectionEnd ?? el.value.length
    const nextDigits = (el.value.slice(0, s) + data + el.value.slice(end)).replace(/\D/g, '')
    if (nextDigits.length > 12) {
      e.preventDefault()
      setWarn('Maksimal 12 digit.')
    }
  }
  const handlePaste = e => {
    const text = e.clipboardData?.getData('text') || ''
    if (!text) return
    const el = e.target
    const s = el.selectionStart ?? el.value.length, end = el.selectionEnd ?? el.value.length
    const pastedDigits = text.replace(/\D/g, '')
    const hasInvalid = /\D/.test(text)
    const tooLong = (el.value.slice(0, s) + pastedDigits + el.value.slice(end)).replace(/\D/g, '').length > 12
    const nextWarn = tooLong ? 'Maksimal 12 digit.' : hasInvalid ? 'Hanya angka yang diperbolehkan.' : ''
    if (nextWarn) {
      keepWarn.current = nextWarn
      setWarn(nextWarn)
    }
    if (!pastedDigits) {
      e.preventDefault()
      keepWarn.current = ''
    }
  }
  const format = e => {
    const el = e.target, raw = el.value
    const formatted = money(raw)
    const rawDigits = raw.replace(/\D/g, '')
    const isDelete = Boolean(e.nativeEvent?.inputType?.startsWith('delete'))
    const hasNonDigit = /[^\d.]/.test(raw) || (!isDelete && (raw.match(/\./g) || []).length > (formatted.match(/\./g) || []).length)
    const tooLong = rawDigits.length > 12
    const digits = raw.slice(0, el.selectionStart).replace(/\D/g, '').length
    el.value = formatted
    let p = 0, n = 0
    while (p < el.value.length && n < digits) { if (/\d/.test(el.value[p])) n++; p++ }
    el.setSelectionRange(p, p)
    setHint(words(toNum(el.value)))
    if (keepWarn.current) {
      setWarn(keepWarn.current)
      keepWarn.current = ''
    } else {
      setWarn(tooLong ? 'Maksimal 12 digit.' : hasNonDigit ? 'Hanya angka yang diperbolehkan.' : '')
    }
    onInput?.(e)
  }
  const activeError = error || warn
  return (
    <label className="field">{label}
      <span className="money"><input name={name} inputMode="numeric" autoComplete="off" aria-invalid={activeError ? true : undefined} defaultValue={money(value)} onBeforeInput={handleBeforeInput} onPaste={handlePaste} onInput={format} /></span>
      {activeError ? <small className="neg mt-1.5 block min-h-5" role="alert">{activeError}</small> : <small className="mt-2 block min-h-5">{hint}</small>}
    </label>
  )
}
export function Field({ label, maxLength, error = '', onChange, ...props }) {
  const [over, setOver] = useState(false)
  const [badDate, setBadDate] = useState(false)
  const handleChange = e => {
    const el = e.target
    if (maxLength) {
      if (el.value.length > maxLength) {
        const pos = el.selectionStart
        el.value = el.value.slice(0, maxLength)
        if (typeof pos === 'number') el.setSelectionRange(Math.min(pos, maxLength), Math.min(pos, maxLength))
        setOver(true)
      } else if (el.value.length < maxLength) {
        setOver(false)
      }
    }
    if (props.type === 'date') setBadDate(Boolean(el.validity?.badInput))
    onChange?.(e)
  }
  const activeError = error || (badDate ? 'Format tanggal tidak valid.' : '') || (over ? `Maksimal ${maxLength} karakter.` : '')
  return (
    <label className="field">{label}
      <input autoComplete="off" aria-invalid={activeError ? true : undefined} onChange={handleChange} {...props} />
      {activeError && <small className="neg mt-1.5 block" role="alert">{activeError}</small>}
    </label>
  )
}
export const Bar = ({ value, max, color, label }) => {
  const ratio = max > 0 ? value / max : 0
  return (
    <div className="bar" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <div style={{ width: Math.min(ratio, 1) * 100 + '%', background: color || (ratio > 1 ? '#E58D87' : ratio >= .8 ? '#E7B85B' : 'var(--pri)') }} />
    </div>
  )
}
export const Row = ({ t, onDelete }) => {
  const isIncome = t.type === 'masuk'
  const label = t.note || (isIncome ? 'Pemasukan' : t.cat)
  const time = txTime(t)
  return (
    <div className="row">
      <Tile icon={isIncome ? ArrowDownLeft : (CAT_ICON[t.cat] || Package)} color={isIncome ? '#27866B' : catColor(t.cat)} />
      <div className="min-w-0 flex-1 break-words leading-snug">
        <div>{label}</div>
        <div className="muted text-xs">{t.d}{time ? ` · ${time}` : ''} · {t.type === 'pindah' ? 'Pindah dana' : isIncome ? 'Pemasukan' : t.cat}</div>
      </div>
      <span className={'shrink-0 whitespace-nowrap font-medium ' + (t.type === 'keluar' ? 'neg' : isIncome ? 'pos' : '')}>{isIncome ? '+' : t.type === 'keluar' ? '−' : ''}{rp(t.amt)}</span>
      {onDelete && <button type="button" className="row-del" aria-label={'Hapus ' + label} onClick={() => onDelete(t)}>×</button>}
    </div>
  )
}
const SkelHead = ({ w, side = 0, pill = false }) => (
  <div className="row">
    <div className="flex items-center gap-2">
      <div className="skel" style={{ width: 32, height: 32, borderRadius: 10 }} />
      <div className="skel skel-line" style={{ width: w, height: 18 }} />
    </div>
    {side > 0 && <div className="skel skel-line" style={{ width: side, height: pill ? 28 : 16, borderRadius: pill ? 999 : 8 }} />}
  </div>
)
const SkelMetricCard = ({ w, side, pill = false, subtitle = false, button = false }) => (
  <section className="card">
    <SkelHead w={w} side={side} pill={pill} />
    {subtitle && <div className="skel skel-line" style={{ width: 120, height: 14, marginBottom: 8 }} />}
    <div className="skel" style={{ width: '100%', height: 76, borderRadius: 12, margin: '4px 0 8px' }} />
    <div className="skel" style={{ width: '100%', height: 20, borderRadius: 999, margin: '6px 0 4px' }} />
    <div className="daily-stats">
      <div className="daily-stat">
        <div className="skel skel-line" style={{ width: 64, height: 12 }} />
        <div className="skel skel-line" style={{ width: 92, height: 15, marginTop: 2 }} />
      </div>
      <div className="daily-stat daily-stat-end">
        <div className="skel skel-line" style={{ width: 76, height: 12 }} />
        <div className="skel skel-line" style={{ width: 96, height: 15, marginTop: 2 }} />
      </div>
    </div>
    {button && <div className="skel" style={{ width: '100%', height: 48, borderRadius: 10, marginTop: 12 }} />}
  </section>
)
export const HomeSkeleton = () => (
  <div className="skel-wrap" role="status" aria-busy="true" aria-label="Memuat Savora">
    <div className="page-head">
      <div className="skel skel-line" style={{ width: 112, height: 14, marginBottom: 6 }} />
      <div className="skel skel-line" style={{ width: 210, height: 28 }} />
    </div>
    <div className="grid-cards">
      <section className="card skel-hero">
        <div className="skel skel-line" style={{ width: 76, height: 14 }} />
        <div className="skel skel-line" style={{ width: 196, height: 36, marginTop: 4 }} />
        <div className="skel-hero-meta">
          <div className="skel skel-line" style={{ width: 160, height: 14 }} />
          <div className="skel skel-line" style={{ width: 62, height: 13 }} />
        </div>
      </section>
      <SkelMetricCard w={96} side={90} pill />
      <SkelMetricCard w={140} side={84} />
      <SkelMetricCard w={128} side={84} subtitle button />
      <section className="card">
        <SkelHead w={132} />
        <div className="tx-list">
          {[0, 1, 2].map(i => (
            <div key={i} className="row">
              <div className="skel" style={{ width: 32, height: 32, borderRadius: 10, flexShrink: 0 }} />
              <div className="min-w-0 flex-1">
                <div className="skel skel-line" style={{ width: i === 1 ? '55%' : '68%', height: 15 }} />
                <div className="skel skel-line" style={{ width: '48%', height: 12, marginTop: 5 }} />
              </div>
              <div className="skel skel-line" style={{ width: 72, height: 15, flexShrink: 0 }} />
            </div>
          ))}
        </div>
        <div className="skel" style={{ width: '100%', height: 48, borderRadius: 10, marginTop: 8 }} />
      </section>
      <section className="card">
        <SkelHead w={148} />
        <div className="skel skel-line" style={{ width: '92%', height: 14, marginTop: 4 }} />
        <div className="skel skel-line" style={{ width: '64%', height: 14, marginTop: 8 }} />
      </section>
    </div>
  </div>
)

