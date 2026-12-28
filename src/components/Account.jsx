import { useEffect, useState } from 'react'
import { Cloud, MailCheck } from 'lucide-react'
import { Card, Field } from './index.jsx'
import { ACCENT } from '../lib/accent.js'

const STATUS = { idle: 'Tersinkron', syncing: 'Menyinkron…', offline: 'Offline, akan disinkron nanti', error: 'Gagal menyinkron, akan dicoba lagi' }

export function Account({ account }) {
  const [mode, setMode] = useState('masuk'), [msg, setMsg] = useState(''), [info, setInfo] = useState(''), [busy, setBusy] = useState(false), [armed, setArmed] = useState(false)
  const [pendingEmail, setPendingEmail] = useState(''), [cooldown, setCooldown] = useState(0), [unconfirmedEmail, setUnconfirmedEmail] = useState('')
  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown(c => Math.max(0, c - 1)), 1000)
    return () => clearTimeout(t)
  }, [cooldown])
  if (!account.enabled) return <Card icon={Cloud} color={ACCENT.akun} title="Akun"><p className="muted">Mode lokal. Semua data tersimpan di perangkat ini.</p></Card>
  const run = async fn => { setBusy(true); setMsg(''); const err = await fn(); if (err) setMsg(err); setBusy(false) }
  if (account.session) return (
    <Card icon={Cloud} color={ACCENT.akun} title={account.name}>
      <p className="muted">{account.email} · {STATUS[account.status] || STATUS.idle}</p>
      <button className="btn mt-2" disabled={busy} onClick={() => run(account.logout)}>Keluar</button>
      <button className="btn mt-2" disabled={busy} onClick={() => armed ? run(account.remove) : setArmed(true)} onBlur={() => setArmed(false)}>{armed ? 'Ketuk lagi: hapus akun dan semua data' : 'Hapus akun dan semua data'}</button>
      {msg && <p className="neg mt-2" role="alert">{msg}</p>}
    </Card>
  )
  const openVerify = (email, note = '') => {
    setPendingEmail(email)
    setUnconfirmedEmail('')
    setMsg('')
    setInfo(note)
    setCooldown(60)
  }
  const backToLogin = () => {
    setPendingEmail('')
    setMode('masuk')
    setMsg('')
    setInfo('')
    setCooldown(0)
  }
  if (pendingEmail) return (
    <Card icon={MailCheck} color={ACCENT.akun} title="Verifikasi email">
      <p className="muted">Kami telah mengirim email verifikasi ke <strong style={{ color: 'var(--fg)' }}>{pendingEmail}</strong>. Cek kotak masuk atau folder spam, lalu klik tautan konfirmasi atau masukkan kode OTP 6–8 digit di bawah.</p>
      <form className="mt-3" onSubmit={e => {
        e.preventDefault()
        const f = Object.fromEntries(new FormData(e.currentTarget))
        run(async () => {
          const err = await account.verifySignupOtp(pendingEmail, f.otp)
          if (err) return err
          setPendingEmail('')
          setInfo('')
          setCooldown(0)
          return ''
        })
      }}>
        <Field label="Kode verifikasi email" name="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={8} placeholder="6–8 digit" required />
        <button className="btn primary" disabled={busy}>Verifikasi email</button>
      </form>
      <button type="button" className="btn mt-2" disabled={busy || cooldown > 0} onClick={() => run(async () => {
        const err = await account.resendSignupOtp(pendingEmail)
        if (err) return err
        setCooldown(60)
        setInfo(`Email verifikasi dikirim ulang ke ${pendingEmail}.`)
        return ''
      })}>{cooldown > 0 ? `Kirim ulang email (${cooldown} dtk)` : 'Kirim ulang email'}</button>
      <button type="button" className="btn mt-2" disabled={busy} onClick={backToLogin}>Ganti email / Kembali ke Masuk</button>
      {info && <p className="muted mt-2" role="status">{info}</p>}
      {msg && <p className="neg mt-2" role="alert">{msg}</p>}
    </Card>
  )
  const submit = e => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget))
    const email = String(f.email || '').trim()
    setInfo('')
    setUnconfirmedEmail('')
    run(async () => {
      if (mode === 'masuk') {
        const res = await account.login(email, f.password)
        if (res && typeof res === 'object' && res.code === 'email_not_confirmed') {
          setUnconfirmedEmail(email)
          return res.message
        }
        return typeof res === 'string' ? res : ''
      }
      const res = await account.register(f)
      if (typeof res === 'string' && res) return res
      if (res?.needsVerification) {
        openVerify(res.email || email, 'Tautan & kode verifikasi sudah dikirim.')
        return ''
      }
      return ''
    })
  }
  return (
    <Card icon={Cloud} color={ACCENT.akun} title="Akun">
      <div className="seg">{[['masuk', 'Masuk'], ['daftar', 'Daftar']].map(([k, l]) => <button key={k} type="button" className="btn" aria-pressed={mode === k} onClick={() => { setMode(k); setMsg(''); setInfo(''); setUnconfirmedEmail('') }}>{l}</button>)}</div>
      <form onSubmit={submit}>
        {mode === 'daftar' && <Field label="Nama tampilan (maks. 20 karakter)" name="name" required maxLength={20} />}
        <Field label="Email" name="email" type="email" required autoCapitalize="none" autoComplete="email" />
        <Field label="Password" name="password" type="password" required minLength={mode === 'daftar' ? 8 : undefined} autoComplete={mode === 'masuk' ? 'current-password' : 'new-password'} />
        <button className="btn primary" disabled={busy}>{mode === 'masuk' ? 'Masuk' : 'Daftar'}</button>
        {info && <p className="muted mt-2" role="status">{info}</p>}
        {msg && <p className="neg mt-2" role="alert">{msg}</p>}
        {unconfirmedEmail && (
          <button type="button" className="btn mt-2" disabled={busy} onClick={() => openVerify(unconfirmedEmail, 'Masukkan kode OTP dari email atau kirim ulang email verifikasi.')}>
            Verifikasi email ini
          </button>
        )}
      </form>
      <p className="muted mt-2">Tanpa akun, data tersimpan di perangkat ini saja.</p>
    </Card>
  )
}

