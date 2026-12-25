import { useState } from 'react'
import { Cloud } from 'lucide-react'
import { Card, Field } from './index.jsx'
import { ACCENT } from '../lib/accent.js'

const STATUS = { idle: 'Tersinkron', syncing: 'Menyinkron…', offline: 'Offline, akan disinkron nanti', error: 'Gagal menyinkron, akan dicoba lagi' }

export function Account({ account }) {
  const [mode, setMode] = useState('masuk'), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [armed, setArmed] = useState(false)
  if (!account.enabled) return <Card icon={Cloud} color={ACCENT.akun} title="Akun"><p className="muted">Mode tamu. Login belum dikonfigurasi: isi kunci Supabase di .env.</p></Card>
  const run = async fn => { setBusy(true); setMsg(''); setMsg(await fn()); setBusy(false) }
  if (account.session) return (
    <Card icon={Cloud} color={ACCENT.akun} title={account.name}>
      <p className="muted">{account.email} · {STATUS[account.status] || STATUS.idle}</p>
      <button className="btn mt-2" disabled={busy} onClick={() => run(account.logout)}>Keluar</button>
      <button className="btn mt-2" disabled={busy} onClick={() => armed ? run(account.remove) : setArmed(true)} onBlur={() => setArmed(false)}>{armed ? 'Ketuk lagi: hapus akun dan semua data' : 'Hapus akun dan semua data'}</button>
      {msg && <p className="neg" role="alert">{msg}</p>}
    </Card>
  )
  const submit = e => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget))
    run(async () => {
      if (mode === 'masuk') return account.login(f.email, f.password)
      const err = await account.register(f)
      if (err) return err
      setMode('masuk')
      return 'Akun dibuat. Kalau Supabase meminta konfirmasi email, cek emailmu dulu, lalu masuk.'
    })
  }
  return (
    <Card icon={Cloud} color={ACCENT.akun} title="Akun">
      <div className="seg">{[['masuk', 'Masuk'], ['daftar', 'Daftar']].map(([k, l]) => <button key={k} type="button" className="btn" aria-pressed={mode === k} onClick={() => { setMode(k); setMsg('') }}>{l}</button>)}</div>
      <form onSubmit={submit}>
        {mode === 'daftar' && <Field label="Nama tampilan (maks. 20 karakter)" name="name" required maxLength={20} />}
        <Field label="Email" name="email" type="email" required autoCapitalize="none" autoComplete="email" />
        <Field label="Password" name="password" type="password" required minLength={mode === 'daftar' ? 8 : undefined} autoComplete={mode === 'masuk' ? 'current-password' : 'new-password'} />
        <button className="btn primary" disabled={busy}>{mode === 'masuk' ? 'Masuk' : 'Daftar'}</button>
        {msg && <p className={mode === 'masuk' && !msg.startsWith('Akun dibuat') ? 'neg' : 'muted'} role="alert">{msg}</p>}
      </form>
      <p className="muted mt-2">Tanpa akun, data tersimpan di perangkat ini saja.</p>
    </Card>
  )
}
