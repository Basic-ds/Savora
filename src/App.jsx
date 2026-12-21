import { useEffect, useRef, useState } from 'react'
import { Toaster, toast } from 'sonner'
import { House, ReceiptText, Sparkles, ChartPie, UserRound, Moon, Sun, Cloud, CloudOff, RefreshCw } from 'lucide-react'
import { load, store, seed, mood, cleanName } from './lib/data.js'
import { Savi } from './components/index.jsx'
import { supabase } from './lib/supabase.js'
import { pull, push } from './lib/cloud.js'
import { stamp, merge, adopt, isDirty, hasData } from './lib/sync.js'
import { STATUS } from './components/Account.jsx'
import { Home, Activity, Assistant, Budget, Savings, Profile } from './pages/index.jsx'

const ICONS = { Home: House, Activity: ReceiptText, AI: Sparkles, Budget: ChartPie }
const PAGES = { Home, Activity, AI: Assistant, Budget, Savings }

export default function App() {
  const [s, setState] = useState(load), [tab, setTab] = useState('Home'), [sub, setSub] = useState('add'), [open, setOpen] = useState(false), [chat, setChat] = useState(() => { try { return JSON.parse(localStorage.getItem('savora-chat')) || [] } catch { return [] } })
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('savora-theme')
      if (saved === 'light' || saved === 'dark') return saved
    } catch { /* menggunakan preferensi sistem */ }
    return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })
  const dialog = useRef(null), latest = useRef(s)
  latest.current = s
  const [session, setSession] = useState(null), [status, setStatus] = useState('guest'), [choice, setChoice] = useState(null)
  const busy = useRef(false), again = useRef(false)
  const rawSet = next => { latest.current = next; setState(next) }
  // setiap perubahan dari pengguna diberi cap waktu agar bisa disinkron; null berarti kembali ke data contoh
  const setS = next => {
    if (next === null) { setState(p => stamp(p, seed())); setOpen(false); setChat([]); toast('Data contoh dikembalikan'); return }
    setState(prev => stamp(prev, typeof next === 'function' ? next(prev) : next))
  }
  const finish = async (r, flag) => {
    if (JSON.stringify(r.state) !== JSON.stringify(latest.current)) rawSet(r.state)
    if (r.pushTx.length || r.pushState) await push(supabase, session.user.id, r)
    try { localStorage.setItem(flag, '1') } catch { /* sinkron berikutnya akan menanyakan lagi */ }
  }
  const syncNow = async () => {
    if (!supabase || !session) return
    if (busy.current) { again.current = true; return }
    busy.current = true; setStatus('syncing')
    try {
      do {
        again.current = false
        const remote = await pull(supabase), local = latest.current, flag = 'savora-synced-' + session.user.id
        let r
        if (!hasData(remote)) r = adopt(local, remote, 'device') // akun baru: unggah data perangkat
        else if (localStorage.getItem(flag)) r = merge(local, remote)
        else if (!isDirty(local)) r = adopt(local, remote, 'account') // perangkat baru tanpa data sendiri
        else { setChoice({ remote }); setStatus('idle'); return }
        await finish(r, flag)
      } while (again.current)
      setStatus('idle')
    } catch { setStatus(navigator.onLine ? 'error' : 'offline') } finally { busy.current = false }
  }
  const choose = async mode => {
    const { remote } = choice
    setChoice(null); setStatus('syncing')
    try { await finish(adopt(latest.current, remote, mode), 'savora-synced-' + session.user.id); setStatus('idle') } catch { setStatus('error') }
  }
  const api = async (url, body, token) => {
    const r = await fetch(url, { method: body === undefined ? 'DELETE' : 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) }, body: body && JSON.stringify(body) })
    return { ok: r.ok, ...(await r.json().catch(() => ({}))) }
  }
  const leave = () => { rawSet(seed()); setChat([]); setOpen(false) }
  const reason = e => e.code === 'email_not_confirmed' ? 'Email belum dikonfirmasi. Cek emailmu dulu.' : e.code === 'invalid_credentials' ? 'Email atau password salah.' : 'Gagal masuk. Coba lagi.'
  const account = {
    enabled: !!supabase, session, status, name: s.name, email: session?.user?.email,
    login: async (email, password) => {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      return error ? reason(error) : ''
    },
    register: async ({ name, email, password }) => {
      const display = cleanName(name)
      const { error } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { display_name: display } } })
      return error ? (error.code === 'weak_password' ? 'Password terlalu lemah.' : 'Pendaftaran gagal. Coba lagi.') : ''
    },
    logout: async () => { await syncNow(); await supabase.auth.signOut(); leave(); toast('Kamu sudah keluar'); return '' },
    remove: async () => {
      const r = await api('/api/account', undefined, session.access_token)
      if (!r.ok) return r.error || 'Gagal menghapus akun.'
      try { localStorage.removeItem('savora-synced-' + session.user.id) } catch { /* abaikan */ }
      await supabase.auth.signOut(); leave(); toast('Akun dihapus'); return ''
    },
  }
  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, sess) => setSession(sess))
    return () => data.subscription.unsubscribe()
  }, [])
  const uid = session?.user?.id
  useEffect(() => {
    if (!uid) { setStatus('guest'); return }
    // nama dari saat daftar dipakai kalau perangkat ini masih memakai nama bawaan
    const chosen = session.user.user_metadata?.display_name
    if (chosen && latest.current.name === 'Mahasiswa') setS(p => ({ ...p, name: cleanName(chosen) }))
    syncNow()
  }, [uid])
  useEffect(() => { if (!uid) return; const t = setTimeout(syncNow, 3000); return () => clearTimeout(t) }, [s, uid])
  useEffect(() => {
    if (!uid) return
    const wake = () => document.visibilityState === 'visible' && syncNow()
    addEventListener('online', syncNow); document.addEventListener('visibilitychange', wake)
    return () => { removeEventListener('online', syncNow); document.removeEventListener('visibilitychange', wake) }
  }, [uid])
  useEffect(() => store(s), [s])
  useEffect(() => { try { localStorage.setItem('savora-chat', JSON.stringify(chat.slice(-30))) } catch { /* diblokir */ } }, [chat])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('savora-theme', theme) } catch { /* tema tetap aktif untuk sesi ini */ }
  }, [theme])
  useEffect(() => { open ? dialog.current.showModal() : dialog.current.close() }, [open])
  const go = (t, view = 'add') => { setTab(t); setSub(view); window.scrollTo(0, 0) }
  const Page = PAGES[tab]
  return <>
    <header>
      <div className="flex items-center gap-3"><Savi mood={mood(s)} /><div><strong className="text-xl">Savora</strong><small className="tagline">Your Money, Your Goals</small></div></div>
      <div className="header-actions">
        {session && <span className="sync" role="status" aria-label={STATUS[status]} title={STATUS[status]}>{status === 'syncing' ? <RefreshCw className="animate-spin" size={18} aria-hidden="true" /> : status === 'idle' ? <Cloud size={18} aria-hidden="true" /> : <CloudOff size={18} aria-hidden="true" />}</span>}
        <button className="avatar theme-toggle" aria-label={`Ganti ke mode ${theme === 'light' ? 'gelap' : 'terang'}`} title={`Mode ${theme === 'light' ? 'gelap' : 'terang'}`} onClick={() => setTheme(current => current === 'light' ? 'dark' : 'light')}>
          {theme === 'light' ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
        </button>
        <button className="avatar" aria-label="Buka profil" onClick={() => setOpen(true)}><UserRound aria-hidden="true" /></button>
      </div>
    </header>
    <main key={tab}><Page s={s} setS={setS} go={go} sub={sub} setSub={setSub} chat={chat} setChat={setChat} getS={() => latest.current} /></main>
    <dialog ref={dialog} onClose={() => setOpen(false)} aria-label="Profile">{open && <Profile s={s} setS={setS} close={() => setOpen(false)} account={account} />}</dialog>
    <nav aria-label="Menu utama">{Object.entries(ICONS).map(([name, I]) => <button key={name} aria-current={tab === name ? 'page' : undefined} onClick={() => go(name)}><span className="navicon"><I size={20} aria-hidden="true" /></span>{name === 'AI' ? 'AI Assistant' : name}</button>)}</nav>
    {choice && <div className="scrim" role="dialog" aria-modal="true" aria-labelledby="sync-title"><div className="card max-w-sm">
      <h2 id="sync-title" className="mb-2 font-semibold">Data apa yang dipakai?</h2>
      <p className="muted">Akun ini sudah punya data, dan perangkat ini juga punya data sendiri.</p>
      <button className="btn primary mt-3" onClick={() => choose('account')}>Pakai data akun</button>
      <button className="btn mt-2" onClick={() => choose('device')}>Pakai data perangkat ini (menggantikan akun)</button>
    </div></div>}
    <Toaster position="bottom-center" offset={{ bottom: 88 }} mobileOffset={{ bottom: 88 }} />
  </>
}
