import { useState } from 'react'
import { rp } from '../lib/data.js'
import { CAT_ICON } from './index.jsx'
import { Package } from 'lucide-react'

const SIZE = 220
const CENTER = SIZE / 2
const RADIUS = 80
const STROKE = 24
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

export function DonutChart({ items, totalValue, centerLabel, subLabel, emptyText, emptyAction }) {
  const [locked, setLocked] = useState(null)
  const [hovered, setHovered] = useState(null)
  const sum = totalValue > 0 ? totalValue : items.reduce((a, i) => a + i.value, 0)
  const positiveCount = items.filter(i => i.value > 0).length
  const gap = positiveCount > 1 ? 3 : 0

  let offset = 0
  const slices = items.map(item => {
    const share = sum > 0 ? item.value / sum : 0
    const rawLength = share * CIRCUMFERENCE
    const dashLength = item.value > 0 ? Math.max(0, rawLength - gap) : 0
    const slice = { ...item, share, dashLength, offset }
    offset += rawLength
    return slice
  })

  const activeName = locked ?? hovered
  const selected = slices.find(i => i.name === activeName) || null
  const toggle = name => {
    setHovered(null)
    setLocked(cur => (cur === name ? null : name))
  }
  const onEnter = (e, name) => {
    if (e.pointerType === 'mouse') setHovered(name)
  }
  const onLeave = (e, name) => {
    if (e.pointerType === 'mouse') setHovered(cur => (cur === name ? null : cur))
  }
  const onSliceKey = (e, name) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      toggle(name)
    }
  }
  const displayTitle = selected ? selected.name : centerLabel
  const displayValue = selected ? rp(selected.value) : rp(sum)
  const displaySub = selected ? `${Math.round((selected.share || 0) * 100)}% dari total` : subLabel
  const showEmpty = sum <= 0 && !items.length

  if (showEmpty) {
    return (
      <div className="donut-layout">
        <div className="donut-wrap">
          <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="donut-svg" role="img" aria-label={emptyText}>
            <circle cx={CENTER} cy={CENTER} r={RADIUS} fill="none" stroke="var(--line)" strokeWidth={STROKE} />
          </svg>
          <div className="donut-center">
            <span className="donut-label">{centerLabel}</span>
            <span className="donut-value">{rp(0)}</span>
          </div>
        </div>
        <div className="donut-empty">
          <p className="muted">{emptyText}</p>
          {emptyAction}
        </div>
      </div>
    )
  }

  return (
    <div className="donut-layout">
      <div className="donut-wrap">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="donut-svg" role="img" aria-label={`${centerLabel}: ${rp(sum)}`}>
          <circle cx={CENTER} cy={CENTER} r={RADIUS} fill="none" stroke="var(--line)" strokeWidth={STROKE} />
          <g transform={`rotate(-90 ${CENTER} ${CENTER})`}>
            {slices.filter(s => s.value > 0).map(s => {
              const isSelected = selected?.name === s.name
              const isDimmed = selected && !isSelected
              return (
                <circle
                  key={s.name}
                  cx={CENTER}
                  cy={CENTER}
                  r={RADIUS}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={isSelected ? STROKE + 5 : STROKE}
                  strokeDasharray={`${s.dashLength} ${CIRCUMFERENCE}`}
                  strokeDashoffset={-s.offset}
                  strokeLinecap="butt"
                  className="donut-slice"
                  opacity={isDimmed ? 0.3 : 1}
                  role="button"
                  tabIndex={0}
                  aria-label={`${s.name}: ${rp(s.value)} (${Math.round(s.share * 100)}%)`}
                  aria-pressed={locked === s.name}
                  onPointerEnter={e => onEnter(e, s.name)}
                  onPointerLeave={e => onLeave(e, s.name)}
                  onClick={() => toggle(s.name)}
                  onKeyDown={e => onSliceKey(e, s.name)}
                />
              )
            })}
          </g>
        </svg>
        <div className="donut-center" aria-live="polite">
          <span className="donut-label">{displayTitle}</span>
          <span className="donut-value">{displayValue}</span>
          {displaySub && <span className="donut-sub">{displaySub}</span>}
        </div>
      </div>

      <div className="donut-legend" role="group" aria-label="Keterangan grafik">
        {slices.map(s => {
          const Icon = CAT_ICON[s.name] || Package
          const isSelected = selected?.name === s.name
          const isDimmed = selected && !isSelected
          return (
            <button
              key={s.name}
              type="button"
              className={'legend-row' + (isSelected ? ' is-active' : '')}
              style={{ '--k': s.color, opacity: isDimmed ? 0.55 : (s.value > 0 ? 1 : 0.72) }}
              aria-pressed={locked === s.name}
              onPointerEnter={e => onEnter(e, s.name)}
              onPointerLeave={e => onLeave(e, s.name)}
              onClick={() => toggle(s.name)}
            >
              <span className="legend-dot" style={{ background: s.color }} aria-hidden="true" />
              <Icon size={16} className="legend-icon" aria-hidden="true" />
              <span className="legend-name">{s.name}</span>
              <span className="legend-meta">
                <span>{rp(s.value)}</span>
                <span className="legend-sep muted" aria-hidden="true">·</span>
                <span className="muted">{Math.round(s.share * 100)}%</span>
              </span>
            </button>
          )
        })}
        {sum <= 0 && (
          <div className="mt-2">
            <p className="muted">{emptyText}</p>
            {emptyAction}
          </div>
        )}
      </div>
    </div>
  )
}
