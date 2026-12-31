import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from 'react'
import Harita from './pages/Harita'
import Ikiz from './pages/Ikiz'
import Veri from './pages/Veri'
import { closeLogin, login, send, setHosp, setRole, useStore } from './store'
import { HOSP } from './config'
import { clock } from './level'
import type { Alert } from './sim/types'
const Acil = lazy(() => import('./pages/Acil')), Tahmin = lazy(() => import('./pages/Tahmin')), Akis = lazy(() => import('./pages/Akis')), Simulasyon = lazy(() => import('./pages/Simulasyon')), Saatler = lazy(() => import('./pages/Saatler')), Asistan = lazy(() => import('./pages/Asistan')), Hastaneler = lazy(() => import('./pages/Hastaneler')), Backdrop = lazy(() => import('./three/Backdrop'))
const PAGES: Record<string, { n: string; C: ComponentType; admin?: boolean }> = { harita: { n: 'Harita', C: Harita }, ikiz: { n: 'Dijital ikiz', C: Ikiz }, acil: { n: 'Acil servis', C: Acil }, tahmin: { n: 'Tahmin', C: Tahmin }, saatler: { n: 'Saatler', C: Saatler }, asistan: { n: 'Asistan', C: Asistan }, akis: { n: 'Hasta akışı', C: Akis, admin: true }, simulasyon: { n: 'Simülasyon', C: Simulasyon, admin: true }, hastaneler: { n: 'Hastaneler', C: Hastaneler, admin: true }, veri: { n: 'Veri', C: Veri } }
const read = () => { const k = location.hash.slice(1); return PAGES[k] ? k : 'harita' }
export default function App() {
  const snap = useStore(s => s.snap), offline = useStore(s => s.offline), role = useStore(s => s.role), [page, setPage] = useState(read), [prog, setProg] = useState(0), main = useRef<HTMLElement>(null), P = PAGES[page]
  useEffect(() => { const f = () => { setPage(read()); scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  useEffect(() => { const a = document.querySelector<HTMLElement>('nav a[aria-current]'), n = a?.parentElement; if (a && n) n.scrollTo({ left: a.offsetLeft - n.offsetLeft - (n.clientWidth - a.offsetWidth) / 2 }) }, [page, role])
  const locked = P.admin && role !== 'yonetim'
  return <>
    <Suspense fallback={<div className="backdrop" />}><Backdrop page={page} onReady={setProg} /></Suspense>
    <div className="veil" aria-hidden />
    <header className="top">
      <a className="logo" href="#harita" aria-label="MedPulse AI ana sayfa"><svg viewBox="0 0 64 28" aria-hidden><path d="M2 16h14l5-12 9 21 6-13 3 4h23" /></svg><span>MedPulse AI</span></a>
      <nav aria-label="Sayfalar">{Object.entries(PAGES).filter(([, p]) => !p.admin || role === 'yonetim').map(([k, p]) => <a key={k} href={'#' + k} aria-current={k === page ? 'page' : undefined}>{p.n}</a>)}</nav>
      <div className="who seg" role="group" aria-label="Görünüm"><button aria-pressed={role === 'vatandas'} onClick={() => void setRole('vatandas')}>Vatandaş</button><button aria-pressed={role === 'yonetim'} onClick={() => void setRole('yonetim')}>Yönetim</button></div>
    </header>
    <main ref={main} key={page} className={'p-' + page}>
      {snap && offline && <p className="offl" role="status">Sunucu bağlantısı koptu, yeniden bağlanılıyor. Ekrandaki sayılar son alınan değerler.</p>}
      {!snap ? <p className="wait">{offline ? 'Sunucuya ulaşılamıyor, yeniden deneniyor' : 'Canlı veri hazırlanıyor'}</p> : locked ? <section className="card gate"><h1>{P.n}</h1><p>{page === 'hastaneler' ? 'Hastane ekleme ve kaldırma yalnızca yönetime açık.' : 'Bu ekran personel, hasta hareketi ve kapasite bilgisi içerdiği için yalnızca hastane yönetimine açık.'}</p><button className="btn" onClick={() => void setRole('yonetim')}>Yönetim görünümüne geç</button></section> : <Suspense fallback={<p className="wait">Açılıyor</p>}><P.C /></Suspense>}
    </main>
    <footer className="bottom"><p>MedPulse AI, yarışma prototipi. Bütün sayılar simülasyon verisidir ve gerçek hastanelerin durumunu göstermez. Acil durumda 112’yi arayın.</p>{prog < 1 && <p>3D sahne yükleniyor, %{Math.round(prog * 100)}</p>}</footer>
    {snap && role === 'yonetim' && <Bar />}
    {role === 'yonetim' && <Toasts />}
    <Login />
  </>
}
function Bar() {
  const s = useStore(x => x.snap)!, id = useStore(x => x.hosp)
  return <div className="bar" role="toolbar" aria-label="Simülasyon kontrolü"><span className="clk"><small>Simülasyon saati</small>{clock(s.t)}</span><button className="ghost" onClick={() => send({ type: 'pause', value: !s.paused })}>{s.paused ? 'Devam et' : 'Duraklat'}</button><div className="seg" role="group" aria-label="Hız">{[1, 20, 60].map(v => <button key={v} aria-pressed={s.speed === v} onClick={() => send({ type: 'speed', value: v })}>{v}×</button>)}</div><button className="btn" onClick={() => send({ type: 'add', hosp: id, n: 100 })}>+100 hasta</button><button className="ghost" onClick={() => send({ type: 'reset' })}>Başa al</button></div>
}
function Toasts() {
  const snap = useStore(s => s.snap), seen = useRef<Record<string, number>>({}), [list, setList] = useState<(Alert & { h: string; k: string })[]>([]), hosp = useStore(s => s.hosp)
  useEffect(() => {
    if (!snap) return; const add: typeof list = []
    for (const [h, s] of Object.entries(snap.hospitals)) for (const a of s.alerts) { const k = h + a.id; if (snap.t - (seen.current[k] ?? -1e12) > 45 * 6e4) { seen.current[k] = snap.t; if (h === hosp || (a.level === 'critical' && HOSP[h]?.city === HOSP[hosp]?.city)) add.push({ ...a, h, k: k + snap.t }) } }
    if (add.length) setList(l => [...add.slice(0, 1), ...l].slice(0, 1))
  }, [snap])
  useEffect(() => { if (!list.length) return; const t = setTimeout(() => setList(l => l.slice(0, -1)), 9000); return () => clearTimeout(t) }, [list])
  return <div className="toasts" role="status" aria-live="polite">{list.map(a => <div key={a.k} className={'toast ' + a.level}><b>{a.title}</b><small>{HOSP[a.h].short}, {clock(a.at)}</small><p>{a.text}</p><p><a href="#simulasyon" onClick={() => setHosp(a.h)}>Simüle et</a><button className="link" onClick={() => setList(l => l.filter(x => x.k !== a.k))}>Kapat</button></p></div>)}</div>
}
function Login() {
  const open = useStore(s => s.askLogin), [bad, setBad] = useState(false), ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { open ? ref.current?.showModal() : ref.current?.close() }, [open])
  return <dialog ref={ref} onClose={closeLogin}><form onSubmit={async e => { e.preventDefault(); setBad(!(await login(String(new FormData(e.currentTarget).get('sifre'))))) }}><h2>Yönetim girişi</h2><label className="fld">Şifre<input id="sifre" name="sifre" type="password" autoComplete="current-password" required /></label>{bad && <p className="err" role="alert">Şifre hatalı</p>}<p className="foot"><button className="btn">Giriş yap</button><button type="button" className="link" onClick={closeLogin}>Vazgeç</button></p></form></dialog>
}
