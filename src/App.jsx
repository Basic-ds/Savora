import { useEffect, useRef, useState } from 'react'
import { Toaster, toast } from 'sonner'
import { load, store, seed, mood } from './lib/data.js'
import { Savi } from './components/index.jsx'
import { Home, Activity, Assistant, Budget, Savings, Profile } from './pages/index.jsx'

const ICONS = { Home: 'M4 11l8-7 8 7v9H4z', Activity: 'M5 7h14M5 12h14M5 17h9', AI: 'M4 5h16v11H9l-5 4z', Budget: 'M4 7h16v12H4zM4 11h16' }
const PAGES = { Home, Activity, AI: Assistant, Budget, Savings }
const Icon = ({ d }) => <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-[1.8]" aria-hidden="true"><path d={d} strokeLinecap="round" strokeLinejoin="round" /></svg>

export default function App() {
  const [s, setState] = useState(load), [tab, setTab] = useState('Home'), [sub, setSub] = useState('add'), [open, setOpen] = useState(false)
  const [theme, setTheme] = useState(() => localStorage.getItem('savora-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
  const dialog = useRef(null)
  // null berarti hapus semua dan kembali ke data contoh
  const setS = next => { if (next === null) { setState(seed()); setOpen(false); toast('Data contoh dikembalikan.') } else setState(next) }
  useEffect(() => store(s), [s])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('savora-theme', theme)
  }, [theme])
  useEffect(() => { open ? dialog.current.showModal() : dialog.current.close() }, [open])
  const go = (t, view = 'add') => { setTab(t); setSub(view); window.scrollTo(0, 0) }
  const Page = PAGES[tab]
  return <>
    <header>
      <div className="flex items-center gap-3"><Savi mood={mood(s)} /><div><strong className="text-xl">Savora</strong><small className="tagline">Your Money, Your Goals.</small></div></div>
      <div className="header-actions">
        <button className="avatar theme-toggle" aria-label={`Ganti ke mode ${theme === 'light' ? 'gelap' : 'terang'}`} title={`Mode ${theme === 'light' ? 'terang' : 'gelap'}`} onClick={() => setTheme(t => t === 'light' ? 'dark' : 'light')}>
          <Icon d={theme === 'light' ? 'M21 12.8A9 9 0 1111.2 3 7 7 0 0021 12.8z' : 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4M16 12a4 4 0 11-8 0 4 4 0 018 0z'} />
        </button>
        <button className="avatar" aria-label="Buka profil" onClick={() => setOpen(true)}><Icon d="M12 12a4 4 0 100-8 4 4 0 000 8zM5 20c1-5 13-5 14 0" /></button>
      </div>
    </header>
    <main key={tab} className="enter"><Page s={s} setS={setS} go={go} sub={sub} setSub={setSub} /></main>
    <dialog ref={dialog} onClose={() => setOpen(false)} aria-label="Profile">{open && <Profile s={s} setS={setS} close={() => setOpen(false)} />}</dialog>
    <nav aria-label="Menu utama">{Object.entries(ICONS).map(([name, d]) => <button key={name} aria-current={tab === name ? 'page' : undefined} onClick={() => go(name)}><Icon d={d} />{name === 'AI' ? 'AI Assistant' : name}</button>)}</nav>
    <Toaster position="bottom-center" offset={{ bottom: 88 }} mobileOffset={{ bottom: 88 }} />
  </>
}
