const TONE = { aman: '#27866B', 'hati-hati': '#A87415', tunda: '#C4544D' }
// kesimpulan, dampak, dan pilihan; warna selalu disertai teks
export function DecisionCard({ decision, onPick }) {
  return (
    <section className="card tint enter" style={{ '--k': TONE[decision.verdict] }} aria-label="Analisis keputusan">
      <p className="font-semibold" style={{ color: TONE[decision.verdict] }}>Kesimpulan: {decision.title}</p>
      <div className="mt-2">{decision.rows.map(([label, before, after]) => (
        <div key={label} className="row"><span className="muted">{label}</span><span className="text-right">{before} → <b>{after}</b></span></div>
      ))}</div>
      {decision.options.length > 0 && <>
        <p className="mt-2 font-semibold">Pilihan</p>
        {decision.options.map((o, i) => (
          <div key={i} className="row"><div className="min-w-0 flex-1">{o.label}<div className="muted">{o.detail}</div></div>
            {o.proposals?.length > 0 && <button className="chip" disabled={o.picked} onClick={() => onPick(i)}>{o.picked ? 'Dipilih' : 'Pilih'}</button>}</div>
        ))}</>}
    </section>
  )
}
