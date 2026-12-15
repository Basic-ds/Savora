import { useEffect, useRef, useState } from 'react'
import { Toaster, toast } from 'sonner'
import { House, ReceiptText, Sparkles, ChartPie, UserRound, Moon, Sun } from 'lucide-react'
import { load, store, seed, mood } from './lib/data.js'
import { Savi } from './components/index.jsx'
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
  // null berarti hapus semua dan kembali ke data contoh
  const setS = next => { if (next === null) { setState(seed()); setOpen(false); setChat([]); toast('Data contoh dikembalikan.') } else setState(next) }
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
      <div className="flex items-center gap-3"><Savi mood={mood(s)} /><div><strong className="text-xl">Savora</strong><small className="tagline">Your Money, Your Goals.</small></div></div>
      <div className="header-actions">
        <button className="avatar theme-toggle" aria-label={`Ganti ke mode ${theme === 'light' ? 'gelap' : 'terang'}`} title={`Mode ${theme === 'light' ? 'gelap' : 'terang'}`} onClick={() => setTheme(current => current === 'light' ? 'dark' : 'light')}>
          {theme === 'light' ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
        </button>
        <button className="avatar" aria-label="Buka profil" onClick={() => setOpen(true)}><UserRound aria-hidden="true" /></button>
      </div>
    </header>
    <main key={tab} className="enter"><Page s={s} setS={setS} go={go} sub={sub} setSub={setSub} chat={chat} setChat={setChat} getS={() => latest.current} /></main>
    <dialog ref={dialog} onClose={() => setOpen(false)} aria-label="Profile">{open && <Profile s={s} setS={setS} close={() => setOpen(false)} />}</dialog>
    <nav aria-label="Menu utama">{Object.entries(ICONS).map(([name, I]) => <button key={name} aria-current={tab === name ? 'page' : undefined} onClick={() => go(name)}><span className="navicon"><I size={20} aria-hidden="true" /></span>{name === 'AI' ? 'AI Assistant' : name}</button>)}</nav>
    <Toaster
      theme={theme}
      position="bottom-center"
      offset={{ bottom: 88 }}
      mobileOffset={{ bottom: 88 }}
      toastOptions={{
        className: 'savora-toast',
        descriptionClassName: 'savora-toast-description',
      }}
    />
  </>
}
