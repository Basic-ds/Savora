import { useEffect, useRef, useState } from 'react'
import { Toaster, toast } from 'sonner'
import { House, ArrowUpDown, Sparkles, ChartPie, BarChart3, Settings as SettingsIcon, Cloud, CloudOff, RefreshCw } from 'lucide-react'
import { load, store, seed, dailyMood, cleanName, ago, rp } from './lib/data.js'
import { evaluateAutoSave, applyAutoSave, normalizeAutoSave } from './lib/autosave.js'
import { Savi, HomeSkeleton } from './components/index.jsx'
import { supabase } from './lib/supabase.js'
import { pull, push } from './lib/cloud.js'
import { stamp, merge, adopt, isDirty, hasData } from './lib/sync.js'
import { Home, Activity, Assistant, Budget, Analisis, Settings, Profile } from './pages/index.jsx'
import { apiUrl } from './lib/api.js'
import { authRedirectUrl, bindNativeListeners, extractAuthTokens, hideNativeSplash, syncNativeChrome } from './lib/native.js'

const ICONS = { Home: House, Activity: ArrowUpDown, AI: Sparkles, Budget: ChartPie, Analisis: BarChart3 }
const PAGES = { Home, Activity, AI: Assistant, Budget, Analisis }

export default function App() {
  const [s, setState] = useState(load), [tab, setTab] = useState('Home'), [sub, setSub] = useState('add'), [open, setOpen] = useState(false), [panelView, setPanelView] = useState('settings'), [chat, setChat] = useState(() => { try { return JSON.parse(localStorage.getItem('savora-chat')) || [] } catch { return [] } })
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('savora-theme')
      if (saved === 'light' || saved === 'dark') return saved
    } catch { /* menggunakan preferensi sistem */ }
    return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })
  const dialog = useRef(null), closeTimer = useRef(null), saviRef = useRef(null), latest = useRef(s)
  latest.current = s
  const [closing, setClosing] = useState(false), [mounted, setMounted] = useState(false), [saviOpen, setSaviOpen] = useState(false)
  const [booting, setBooting] = useState(() => !matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  const [session, setSession] = useState(null), [status, setStatus] = useState('guest'), [choice, setChoice] = useState(null), [recovery, setRecovery] = useState(false)
  const busy = useRef(false), again = useRef(false)
  const rawSet = next => { latest.current = next; setState(next) }
  const closeDialog = () => setOpen(false)
  const openSettings = () => {
    clearTimeout(closeTimer.current)
    setSaviOpen(false)
    setClosing(false)
    setPanelView('settings')
    setOpen(true)
  }
  // setiap perubahan dari pengguna diberi cap waktu agar bisa disinkron; null berarti kembali ke data contoh
  const setS = next => {
    if (next === null) { setState(p => stamp(p, seed())); closeDialog(); setChat([]); toast('Data contoh dikembalikan.'); return }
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
        const metaName = session.user.user_metadata?.display_name
        if (metaName && r.state.name === 'Guest' && !remote.state?.data?.profile?.v?.name) {
          r = { ...r, state: stamp(r.state, { ...r.state, name: cleanName(metaName) }), pushState: true }
        }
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
  const api = async (url, body, token, method = body === undefined ? 'DELETE' : 'POST') => {
    const r = await fetch(apiUrl(url), { method, headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) }, body: body === undefined ? undefined : JSON.stringify(body) })
    return { ok: r.ok, ...(await r.json().catch(() => ({}))) }
  }
  const leave = () => {
    try { if (uid) localStorage.removeItem('savora-synced-' + uid) } catch { /* abaikan */ }
    setRecovery(false); rawSet(seed()); setChat([]); closeDialog()
  }
  const reason = e => e.code === 'email_not_confirmed' ? { code: 'email_not_confirmed', message: 'Email belum dikonfirmasi. Cek emailmu dulu.' } : e.code === 'invalid_credentials' ? 'Email atau password salah.' : 'Gagal masuk. Coba lagi.'
  const account = {
    enabled: !!supabase, session, status, name: s.name, email: session?.user?.email, recovery,
    login: async (email, password) => {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      return error ? reason(error) : ''
    },
    register: async ({ name, email, password }) => {
      const cleanEmail = email.trim()
      const display = cleanName(name)
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: { data: { display_name: display }, emailRedirectTo: authRedirectUrl() },
      })
      if (error) return error.code === 'weak_password' ? 'Password terlalu lemah.' : 'Pendaftaran gagal. Coba lagi.'
      if (data?.session) return ''
      return { needsVerification: true, email: cleanEmail }
    },
    verifySignupOtp: async (email, raw) => {
      const otp = String(raw || '').replace(/\D/g, '')
      if (!/^\d{6,8}$/.test(otp)) return 'Masukkan kode verifikasi email (6–8 digit).'
      const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: otp, type: 'signup' })
      if (error) return 'Kode verifikasi tidak valid atau sudah kedaluwarsa.'
      toast('Email berhasil diverifikasi.')
      return ''
    },
    resendSignupOtp: async email => {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: { emailRedirectTo: authRedirectUrl() },
      })
      return error ? 'Gagal mengirim ulang email verifikasi. Coba lagi sebentar lagi.' : ''
    },
    requestReset: async email => {
      const clean = email.trim()
      if (!clean) return 'Masukkan email terlebih dahulu.'
      const { error } = await supabase.auth.resetPasswordForEmail(clean, { redirectTo: authRedirectUrl() })
      if (error) return error.code === 'over_email_send_rate_limit' ? 'Terlalu sering meminta reset. Tunggu sebentar lagi.' : 'Gagal mengirim email reset. Coba lagi.'
      return ''
    },
    resetWithOtp: async ({ email, otp: rawOtp, password }) => {
      const otp = String(rawOtp || '').replace(/\D/g, '')
      if (!/^\d{6,8}$/.test(otp)) return 'Masukkan kode reset dari email (6–8 digit).'
      if (!password || password.length < 8) return 'Password baru minimal 8 karakter.'
      const { error: otpErr } = await supabase.auth.verifyOtp({ email: email.trim(), token: otp, type: 'recovery' })
      if (otpErr) return 'Kode reset tidak valid atau sudah kedaluwarsa.'
      const { error: updErr } = await supabase.auth.updateUser({ password })
      if (updErr) return 'Gagal memperbarui password. Coba password yang lebih kuat.'
      setRecovery(false)
      toast('Password berhasil diperbarui.')
      return ''
    },
    updatePassword: async password => {
      if (!password || password.length < 8) return 'Password baru minimal 8 karakter.'
      const { error } = await supabase.auth.updateUser({ password })
      if (error) return 'Gagal memperbarui password. Coba lagi.'
      setRecovery(false)
      toast('Password berhasil diperbarui.')
      return ''
    },
    cancelRecovery: () => setRecovery(false),
    requestDeleteOtp: async () => {
      if (!session?.user?.email) return 'Belum masuk.'
      const { error } = await supabase.auth.signInWithOtp({
        email: session.user.email,
        options: { shouldCreateUser: false },
      })
      return error ? 'Gagal mengirim kode OTP. Tunggu sebentar lalu coba lagi.' : ''
    },
    logout: async () => { await syncNow(); await supabase.auth.signOut(); leave(); toast('Kamu sudah keluar.'); return '' },
    remove: async rawOtp => {
      const otp = String(rawOtp || '').replace(/\D/g, '')
      if (!/^\d{6,8}$/.test(otp)) return 'Masukkan kode verifikasi email (6–8 digit).'
      const r = await api('/api/account', { otp }, session.access_token, 'DELETE')
      if (!r.ok) return r.error || 'Gagal menghapus akun.'
      await supabase.auth.signOut(); leave(); toast('Akun dihapus.'); return ''
    },
  }
  useEffect(() => {
    if (!booting) { hideNativeSplash(); return }
    const t = setTimeout(() => setBooting(false), 450)
    return () => clearTimeout(t)
  }, [booting])
  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((event, sess) => {
      setSession(sess)
      if (event === 'PASSWORD_RECOVERY') {
        setRecovery(true)
        setPanelView('profile')
        setClosing(false)
        setOpen(true)
      } else if (event === 'SIGNED_OUT') {
        setRecovery(false)
      }
    })
    return () => data.subscription.unsubscribe()
  }, [])
  const uid = session?.user?.id
  useEffect(() => {
    if (!uid) { setStatus('guest'); return }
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
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#1E6350' : '#0F3E31') // warna atas header
    syncNativeChrome(theme)
    try { localStorage.setItem('savora-theme', theme) } catch { /* tema tetap aktif untuk sesi ini */ }
  }, [theme])
  useEffect(() => {
    const root = document.documentElement
    const nonText = new Set(['file', 'checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'hidden'])
    const isField = el => el instanceof HTMLElement && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !nonText.has(el.type)))
    const coarse = () => Boolean(matchMedia?.('(pointer: coarse)').matches)
    const ensureVisible = () => {
      const el = document.activeElement
      if (!(el instanceof HTMLElement) || (el.tagName !== 'INPUT' && el.tagName !== 'SELECT' && el.tagName !== 'TEXTAREA')) return
      const vv = window.visualViewport
      const vvTop = vv?.offsetTop || 0
      const vvBottom = vv ? vv.offsetTop + vv.height : window.innerHeight
      const rect = el.getBoundingClientRect()
      const dlg = el.closest('dialog')
      if (dlg) {
        const dRect = dlg.getBoundingClientRect()
        const topSafe = Math.max(dRect.top + 12, vvTop + 8)
        const botSafe = Math.min(dRect.bottom - 12, vvBottom - 12)
        if (rect.bottom > botSafe) dlg.scrollTop += rect.bottom - botSafe + 12
        else if (rect.top < topSafe) dlg.scrollTop -= topSafe - rect.top + 12
        return
      }
      const headerBottom = document.querySelector('header')?.getBoundingClientRect().bottom || 0
      const navTop = root.dataset.kb === 'true' ? Infinity : (document.querySelector('nav')?.getBoundingClientRect().top ?? Infinity)
      const topSafe = Math.max(vvTop + 12, headerBottom + 12)
      const botSafe = Math.min(vvBottom - 16, navTop - 28)
      if (rect.bottom > botSafe) window.scrollBy(0, rect.bottom - botSafe + 16)
      else if (rect.top < topSafe) window.scrollBy(0, rect.top - topSafe - 16)
    }
    let maxH = Math.max(window.innerHeight, window.visualViewport?.height || 0), shrunk = false, tCheck = 0, tOut = 0
    const onFocusIn = e => {
      clearTimeout(tOut)
      if (!isField(e.target) && e.target?.tagName !== 'SELECT') return
      if (isField(e.target) && coarse()) root.dataset.kb = 'true'
      clearTimeout(tCheck)
      tCheck = setTimeout(ensureVisible, 260)
    }
    const onFocusOut = () => {
      clearTimeout(tOut)
      tOut = setTimeout(() => { if (!isField(document.activeElement)) delete root.dataset.kb }, 80)
    }
    const onVvResize = () => {
      const vv = window.visualViewport
      if (!vv) return
      maxH = Math.max(maxH, window.innerHeight, vv.height)
      if (vv.height < maxH * 0.82) {
        shrunk = true
        if (isField(document.activeElement)) { root.dataset.kb = 'true'; ensureVisible() }
      } else if (shrunk && vv.height >= maxH * 0.9) {
        shrunk = false
        delete root.dataset.kb
      }
    }
    const onOrient = () => { maxH = 0; shrunk = false }
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    window.visualViewport?.addEventListener('resize', onVvResize)
    window.addEventListener('orientationchange', onOrient)
    return () => {
      clearTimeout(tCheck); clearTimeout(tOut)
      delete root.dataset.kb
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
      window.visualViewport?.removeEventListener('resize', onVvResize)
      window.removeEventListener('orientationchange', onOrient)
    }
  }, [])
  useEffect(() => bindNativeListeners({
    onAuthUrl: async url => {
      if (!supabase) return
      const tokens = extractAuthTokens(url)
      if (!tokens) return
      let ok = false
      if (tokens.access_token && tokens.refresh_token) {
        const { error } = await supabase.auth.setSession({ access_token: tokens.access_token, refresh_token: tokens.refresh_token })
        ok = !error
      } else if (tokens.code) {
        const { error } = await supabase.auth.exchangeCodeForSession(tokens.code)
        ok = !error
      }
      if (!ok) return
      if (tokens.type === 'recovery') {
        setRecovery(true)
        setPanelView('profile')
        setClosing(false)
        setOpen(true)
        toast('Silakan buat password baru.')
      } else {
        toast('Email berhasil diverifikasi.')
      }
    },
    onBack: () => {
      if (dialog.current?.open) { closeDialog(); return true }
      if (saviOpen) { setSaviOpen(false); return true }
      return false
    },
  }), [saviOpen])
  useEffect(() => {
    const decision = evaluateAutoSave(s, ago(0))
    if (decision.action === 'none') return
    if (decision.action === 'run') {
      const { nextState, tx } = applyAutoSave(s, decision.amount, decision.targetDate)
      setS(nextState)
      if (tx) {
        const msg = decision.reason === 'partial'
          ? `Sisihan otomatis ${rp(tx.amt)} (sisa tersedia) dicatat ke tabungan.`
          : `Sisihan otomatis ${rp(tx.amt)} dicatat ke tabungan.`
        toast(msg, {
          duration: 7000,
          action: {
            label: 'Urungkan',
            onClick: () => setS(p => ({
              ...p,
              tx: p.tx.filter(t => t.id !== tx.id),
              goal: { ...p.goal, have: Math.max(0, p.goal.have - tx.amt) },
              autoSave: { ...normalizeAutoSave(p), lastRunFor: decision.targetDate, pending: null },
            })),
          },
        })
      }
      return
    }
    if (decision.action === 'skip') {
      const { nextState } = applyAutoSave(s, 0, decision.targetDate)
      setS(nextState)
      toast(decision.reason === 'empty'
        ? 'Sisihan otomatis dilewati karena tidak ada sisa dana.'
        : `Sisihan otomatis dilewati karena sisa dana (${rp(decision.available)}) kurang dari rencana.`)
      return
    }
    if (decision.action === 'ask') {
      const cfg = normalizeAutoSave(s)
      setS(prev => ({
        ...prev,
        autoSave: { ...cfg, pending: { amount: decision.amount, available: decision.available, targetDate: decision.targetDate } },
      }))
      toast('Sisa dana kurang untuk sisihan otomatis. Konfirmasi di Budget › Tabungan.', {
        duration: 7000,
        action: { label: 'Buka', onClick: () => go('Budget', 'savings') },
      })
    }
  }, [s.autoSave, s.next, s.set, s.saldoBase, s.tx.length])
  useEffect(() => {
    const el = dialog.current
    if (!el) return
    clearTimeout(closeTimer.current)
    if (open) {
      setClosing(false)
      setMounted(true)
      if (!el.open) el.showModal()
      return
    }
    if (!el.open) {
      setClosing(false)
      setMounted(false)
      setPanelView('settings')
      return
    }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      el.close()
      setClosing(false)
      setMounted(false)
      setPanelView('settings')
      return
    }
    setClosing(true)
    closeTimer.current = setTimeout(() => {
      if (el.open) el.close()
      setClosing(false)
      setMounted(false)
      setPanelView('settings')
    }, 150)
    return () => clearTimeout(closeTimer.current)
  }, [open])
  useEffect(() => {
    if (!saviOpen) return
    const onDown = e => { if (!saviRef.current?.contains(e.target)) setSaviOpen(false) }
    const onKey = e => { if (e.key === 'Escape') setSaviOpen(false) }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey) }
  }, [saviOpen])
  const go = (t, view) => { setSaviOpen(false); setTab(t); setSub(view ?? (t === 'Budget' ? 'budget' : 'add')); window.scrollTo(0, 0) }
  const Page = PAGES[tab]
  const dm = dailyMood(s)
  const saviAria = `Savi: ${dm.label}${dm.pct !== null ? ` ${dm.pct}%` : ''}. Ketuk untuk info batas harian.`
  return <>
    <header>
      <div className="savi-anchor" ref={saviRef}>
        <button type="button" className="savi-btn" aria-expanded={saviOpen} aria-controls="savi-pop" aria-label={saviAria} onClick={() => setSaviOpen(v => !v)}>
          <Savi mood={dm.mood} />
        </button>
        <div><strong className="text-xl">Savora</strong><small className="tagline">Your Money, Your Goals.</small></div>
        <div id="savi-pop" className="savi-pop" data-open={saviOpen ? 'true' : 'false'} role="dialog" aria-label="Status batas harian" aria-hidden={!saviOpen} style={{ '--k': dm.accent }}>
          <span className="savi-pop-title">{dm.label}</span>
          {dm.pct !== null && (
            <>
              <span className="savi-pop-sep" aria-hidden="true">·</span>
              <span className="savi-pop-pct">{dm.pct > 100 ? 'Lewat batas' : `Terpakai ${dm.pct}%`}</span>
            </>
          )}
        </div>
      </div>
      <div className="header-actions">
        {session && <span className="sync" role="status" aria-label={status}>{status === 'syncing' ? <RefreshCw className="animate-spin" size={18} aria-hidden="true" /> : status === 'idle' ? <Cloud size={18} aria-hidden="true" /> : <CloudOff size={18} aria-hidden="true" />}</span>}
        <button className="avatar" aria-label="Buka Settings" title="Settings" onClick={openSettings}><SettingsIcon aria-hidden="true" /></button>
      </div>
    </header>
    <main key={booting ? 'boot' : tab} className="enter">{booting ? <HomeSkeleton /> : <Page s={s} setS={setS} go={go} sub={sub} setSub={setSub} chat={chat} setChat={setChat} getS={() => latest.current} />}</main>
    <dialog
      ref={dialog}
      data-closing={closing ? 'true' : undefined}
      onCancel={e => { e.preventDefault(); closeDialog() }}
      onClose={() => { setOpen(false); setClosing(false); setMounted(false); setPanelView('settings') }}
      onClick={e => {
        if (e.target !== e.currentTarget) return
        const r = e.currentTarget.getBoundingClientRect()
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeDialog()
      }}
      aria-label={panelView === 'profile' ? 'Profil' : 'Settings'}
    >
      {mounted && (
        <div key={panelView} className="enter">
          {panelView === 'profile'
            ? <Profile s={s} setS={setS} back={() => setPanelView('settings')} close={closeDialog} account={account} />
            : <Settings s={s} setS={setS} theme={theme} setTheme={setTheme} openProfile={() => setPanelView('profile')} close={closeDialog} />
          }
        </div>
      )}
    </dialog>
    <nav aria-label="Menu utama">
      <div className="nav-inner">
        {Object.entries(ICONS).map(([name, I]) => {
          const isCenter = name === 'AI'
          return (
            <button key={name} className={isCenter ? 'nav-center' : undefined} aria-current={tab === name ? 'page' : undefined} onClick={() => go(name)}>
              <span className="navicon"><I size={isCenter ? 24 : 22} aria-hidden="true" /></span>
              <span className="navlabel">{name}</span>
            </button>
          )
        })}
      </div>
    </nav>
    {choice && <div className="scrim" role="dialog" aria-modal="true" aria-labelledby="sync-title"><div className="card max-w-sm">
      <h2 id="sync-title" className="mb-2 font-medium">Data apa yang dipakai?</h2>
      <p className="muted">Akun ini sudah punya data, dan perangkat ini juga punya data sendiri.</p>
      <button className="btn primary mt-3" onClick={() => choose('account')}>Pakai data akun</button>
      <button className="btn mt-2" onClick={() => choose('device')}>Pakai data perangkat ini (menggantikan akun)</button>
    </div></div>}
    <Toaster position="bottom-center" offset={{ bottom: 108 }} mobileOffset={{ bottom: 108 }} />
  </>
}
