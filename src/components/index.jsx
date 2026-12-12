import { useState } from 'react'
import { Utensils, Bus, BookOpen, Gamepad2, Package } from 'lucide-react'
import { money, toNum, words, rp, CATS, COLORS } from '../lib/data.js'
import { saviSVG } from '../lib/savi.js'

export const Savi = ({ mood }) => <span key={mood} className="savi fade" dangerouslySetInnerHTML={{ __html: saviSVG(mood) }} />
export const Tile = ({ icon: I, color = '#1F735C' }) => <span className="tile" style={{ '--k': color }}><I size={18} aria-hidden="true" /></span>
export const CAT_ICON = { Makan: Utensils, Transport: Bus, Kuliah: BookOpen, Hiburan: Gamepad2, Lainnya: Package }
export const Card = ({ title, side, icon, color, className = '', children }) => (
  <section className={'card ' + className}>
    {title && <div className="row"><h2 className="flex flex-1 items-center gap-2 font-bold">{icon && <Tile icon={icon} color={color} />}{title}</h2><b>{side}</b></div>}
    {children}
  </section>
)
export function Money({ label, name, value = '' }) {
  const [hint, setHint] = useState(words(toNum(value)))
  const format = e => {
    const el = e.target, digits = el.value.slice(0, el.selectionStart).replace(/\D/g, '').length
    el.value = money(el.value)
    let p = 0, n = 0
    while (p < el.value.length && n < digits) { if (/\d/.test(el.value[p])) n++; p++ }
    el.setSelectionRange(p, p)
    setHint(words(toNum(el.value)))
  }
  return (
    <label className="field">{label}
      <span className="money"><input name={name} inputMode="numeric" autoComplete="off" defaultValue={money(value)} onInput={format} /></span>
      <small className="mt-2 block min-h-5">{hint}</small>
    </label>
  )
}
export const Field = ({ label, ...props }) => <label className="field">{label}<input {...props} /></label>
export const Bar = ({ value, max, color, label }) => {
  const ratio = max > 0 ? value / max : 0
  return (
    <div className="bar" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <div style={{ width: Math.min(ratio, 1) * 100 + '%', background: color || (ratio > 1 ? '#E58D87' : ratio >= .8 ? '#E7B85B' : 'var(--pri)') }} />
    </div>
  )
}
export const pct = (v, max) => max ? Math.round(v / max * 100) + '%' : '–'
export const Row = ({ t, onDelete }) => {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(t.d) ? t.d.slice(8, 10) + '-' + t.d.slice(5, 7) + '-' + t.d.slice(0, 4) : t.d
  return (
    <div className="row">
      <Tile icon={CAT_ICON[t.cat] || Package} color={COLORS[CATS.indexOf(t.cat)]} />
      <div className="min-w-0 flex-1 break-words">{t.note || t.cat}<div className="muted">{date} · {t.type === 'pindah' ? 'Pindah dana' : t.cat}</div></div>
      <span className={'whitespace-nowrap ' + (t.type === 'keluar' ? 'neg' : '')}>{t.type === 'masuk' ? '+' : t.type === 'keluar' ? '−' : ''}{rp(t.amt)}</span>
      {onDelete && <button className="px-3 text-xl" aria-label={'Hapus ' + (t.note || t.cat)} onClick={() => onDelete(t)}>×</button>}
    </div>
  )
}
