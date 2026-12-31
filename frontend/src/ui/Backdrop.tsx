import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../store'
/** Blender'da hazırlanan acil servis sahnesi (blender/acil.py). Üç kamera açısı, 12 saniyelik kesintisiz döngü. Kaynaklar: public/sahne. */
const SHOT: Record<string, 'yol' | 'giris' | 'genis'> = { harita: 'yol', acil: 'giris', asistan: 'yol', ikiz: 'giris', akis: 'giris', tahmin: 'genis', saatler: 'yol', simulasyon: 'genis', hastaneler: 'genis', veri: 'genis' }
const KEY = 'medpulse-hareket', saved = () => { try { return localStorage.getItem(KEY) !== '0' } catch { return true } }
/** Video doğrudan açılamazsa (bazı gömülü görünümler) dosyayı indirip bellekten oynatır. */
async function blob(v: HTMLVideoElement, k: string) {
  if (v.src) return
  try { const type = v.canPlayType('video/webm; codecs="vp9"') ? 'webm' : 'mp4', r = await fetch(`sahne/${k}.${type}`); if (!r.ok) return; v.src = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'video/' + type })); if (v.classList.contains('on')) await v.play() } catch { /* durağan ilk kare kalır */ }
}
export default function Backdrop({ page, foot }: { page: string; foot: HTMLElement | null }) {
  const shot = SHOT[page] ?? 'yol', [on, setOn] = useState(saved), [live, setLive] = useState<string[]>([shot]), box = useRef<HTMLDivElement>(null), occ = useStore(s => s.snap?.hospitals[s.hosp]?.edOcc ?? .5), rate = occ >= .85 ? 1.15 : occ >= .5 ? 1 : .9
  // İlk kullanılan açı yüklenir, ötekiler sayfası açılınca eklenir ve bellekte kalır.
  useEffect(() => { setLive(l => (l.includes(shot) ? l : [...l, shot])) }, [shot])
  useEffect(() => {
    const sync = () => box.current?.querySelectorAll('video').forEach(v => { v.playbackRate = rate; if (on && !document.hidden && v.dataset.k === shot) void v.play().catch(() => {}); else v.pause() })
    sync(); document.addEventListener('visibilitychange', sync); addEventListener('pointerdown', sync, { once: true })
    return () => { document.removeEventListener('visibilitychange', sync); removeEventListener('pointerdown', sync) }
  }, [on, shot, live, rate])
  const flip = () => { try { localStorage.setItem(KEY, on ? '0' : '1') } catch { /* seçim bu oturumda geçerli kalır */ } setOn(!on) }
  return <>
    <div className="backdrop" ref={box} aria-hidden>{live.map(k => <video key={k} data-k={k} className={k + (k === shot ? ' on' : '')} muted loop playsInline autoPlay={on} preload="auto" poster={`sahne/${k}.jpg`}><source src={`sahne/${k}.webm`} type="video/webm" /><source src={`sahne/${k}.mp4`} type="video/mp4" onError={e => void blob(e.currentTarget.parentElement as HTMLVideoElement, k)} /></video>)}</div>
    <div className="veil" aria-hidden />
    {foot && createPortal(<button className="link motion" onClick={flip}>{on ? 'Arka plan hareketini durdur' : 'Arka planı hareketlendir'}</button>, foot)}
  </>
}
