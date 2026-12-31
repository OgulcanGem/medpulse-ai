import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { CFG, HOSP, cityList } from '../config'
import { level, pct } from '../level'
import { getState, setHosp, useStore } from '../store'
const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)
type LL = [number, number]
interface Base { province: LL[][]; land: LL[][]; lakes: LL[][]; rivers: LL[][]; highways: LL[][]; roads: LL[][]; urban: LL[][]; streets: LL[][][]; attribution: string }
/** Etiketi noktanın soluna alınan hastane ve şehirler (çakışmayı önler). */
const LEFT = new Set(['firat', 'kovancilar', 'karakocan', 'hacettepe', 'capa', 'polatli', 'izmirsehir', 'Elazığ', 'Adana', 'Antalya', 'Bursa', 'Eskişehir', 'Kayseri'])
const CITY_ZOOM = 8
/** Çevrimdışı altlık: Türkiye illeri, su, yollar, yerleşim ve Elazığ sokakları. Geri dönen işlev çizimi iptal eder. */
export function drawBase(m: L.Map) {
  let dead = false
  fetch('basemap.json').then(r => r.json()).then((b: Base) => {
    if (dead) return
    const rend = L.canvas({ padding: .4 }), o = { renderer: rend, interactive: false }
    L.polygon(b.land.map(r => [r]), { ...o, color: '#c9d3cb', weight: 1, fillColor: '#e4eae1', fillOpacity: 1 }).addTo(m)
    L.polygon(b.province.map(r => [r]), { ...o, color: '#b4cac3', weight: 1, fillColor: '#f8faf6', fillOpacity: 1 }).addTo(m)
    L.polygon(b.urban.map(r => [r]), { ...o, stroke: false, fillColor: '#dde7df', fillOpacity: 1 }).addTo(m)
    L.polygon(b.lakes.map(r => [r]), { ...o, stroke: false, fillColor: '#a5d8ea', fillOpacity: 1 }).addTo(m); L.polyline(b.rivers, { ...o, color: '#a5d8ea', weight: 1.6 }).addTo(m)
    const minor = L.polyline(b.roads, { ...o, color: '#e9d7ab', weight: 1 }), hw = L.polyline(b.highways, { ...o, color: '#f3c063', weight: 1.6 }).addTo(m)
    const st = b.streets.map((s, i) => L.polyline(s, { ...o, color: ['#f3c063', '#ffffff', '#ffffff'][i], weight: 1 })), casing = b.streets.map(s => L.polyline(s, { ...o, color: '#cbd8d2', weight: 1 }))
    const sync = () => { const z = m.getZoom(); if (z >= 7) minor.addTo(m); else minor.remove(); hw.setStyle({ weight: z < 8 ? 1.4 : z < 10 ? 2.4 : 3.5 }).bringToFront(); const w = [z < 11 ? 0 : z < 13 ? 3 : 6, z < 12 ? 0 : z < 14 ? 2.2 : 5, z < 13 ? 0 : z < 15 ? 1.6 : 4]; casing.forEach((c, i) => { if (w[i]) { c.setStyle({ weight: w[i] + 1.6 }); c.addTo(m) } else c.remove() }); st.forEach((c, i) => { if (w[i]) { c.setStyle({ weight: w[i] }); c.addTo(m) } else c.remove() }); [2, 1, 0].forEach(i => w[i] && casing[i].bringToFront()); [2, 1, 0].forEach(i => w[i] && st[i].bringToFront()) }
    m.on('zoomend', sync); sync(); m.attributionControl.addAttribution(b.attribution.replace('OpenStreetMap katkıcıları', '<a href="https://www.openstreetmap.org/copyright">OpenStreetMap katkıcıları</a>'))
  }).catch(() => {})
  // Yakınlaşınca ayrıntılı OpenStreetMap karoları altlığın üstüne gelir. Karolara ulaşılamazsa altlık görünür kalır.
  m.createPane('karo').style.cssText = 'z-index:450;pointer-events:none'
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { pane: 'karo', minZoom: 11, maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }); tiles.on('tileerror', () => tiles.remove()).addTo(m)
  return () => { dead = true }
}
/** Uzaktan şehir ortalamaları, yakınlaşınca tek tek hastaneler görünür. */
export default function CityMap({ metric, city, onCity }: { metric: 'occ' | 'edOcc'; city: string; onCity: (c: string) => void }) {
  const el = useRef<HTMLDivElement>(null), map = useRef<L.Map>(null), marks = useRef<Record<string, L.Marker>>({}), last = useRef<Record<string, string>>({}), snap = useStore(s => s.snap), hosp = useStore(s => s.hosp), [far, setFar] = useState(true), go = useRef(onCity), first = useRef(true); go.current = onCity
  useEffect(() => {
    const m = map.current = L.map(el.current!, { zoomControl: false, minZoom: 4, maxZoom: 17, zoomSnap: .25, scrollWheelZoom: true, preferCanvas: true, maxBounds: [[32, 20], [46, 51]], maxBoundsViscosity: .8 }); m.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>')
    L.control.zoom({ position: 'bottomright', zoomInTitle: 'Yakınlaştır', zoomOutTitle: 'Uzaklaştır' }).addTo(m); L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(m)
    all(m); const stop = drawBase(m), z = () => setFar(m.getZoom() < CITY_ZOOM); m.on('zoomend', z); z()
    const ro = new ResizeObserver(() => m.invalidateSize()); ro.observe(el.current!)
    return () => { stop(); ro.disconnect(); m.remove(); map.current = null; marks.current = {}; last.current = {} }
  }, [])
  useEffect(() => { if (first.current) { first.current = false; if (!city) return } const m = map.current; if (m) if (city) fly(m, city); else all(m, true) }, [city])
  useEffect(() => {
    const m = map.current; if (!m || !snap) return
    const want: Record<string, { at: LL; name: string; html: string; cls: string; click: () => void }> = {}
    const add = (key: string, id: string, at: LL, v: number, name: string, sub: string, title: string, on: boolean, click: () => void) => { const l = level(v); want[key] = { at, name: title, click, cls: 'pin ' + (LEFT.has(id) ? 'l' : 'rt') + (on ? ' on' : '') + (far ? ' far' : ''), html: `<i style="--c:${l.color};--s:${(2.6 - Math.min(1, v) * 1.7).toFixed(2)}s"></i><span><b>${pct(v)}</b><em>${esc(name)}</em>${sub ? `<small>${esc(sub)}</small>` : ''}</span>` } }
    if (far) for (const c of cityList()) { const l = CFG.hospitals.filter(h => h.city === c && snap.hospitals[h.id]); if (!l.length) continue; const cap = l.reduce((a, h) => a + snap.hospitals[h.id].capacity, 0), v = l.reduce((a, h) => a + snap.hospitals[h.id][metric] * snap.hospitals[h.id].capacity, 0) / cap; add('s:' + c, c, [l.reduce((a, h) => a + h.lat, 0) / l.length, l.reduce((a, h) => a + h.lon, 0) / l.length], v, c, '', `${c}, ${l.length} hastane`, HOSP[hosp]?.city === c, () => { if (HOSP[getState().hosp].city !== c) setHosp(l[0].id); go.current(c); fly(m, c) }) }
    else for (const h of CFG.hospitals) if (snap.hospitals[h.id]) { const v = snap.hospitals[h.id][metric]; add(h.id, h.id, [h.lat, h.lon], v, h.short, level(v).name, h.name, hosp === h.id, () => { setHosp(h.id); m.flyTo([h.lat, h.lon], Math.max(m.getZoom(), 14), { duration: 1.1 }) }) }
    for (const k in marks.current) if (!want[k]) { marks.current[k].remove(); delete marks.current[k]; delete last.current[k] }
    for (const k in want) {
      const w = want[k], key = w.cls + w.html, icon = () => L.divIcon({ className: w.cls, iconSize: [0, 0], html: w.html })
      if (!marks.current[k]) marks.current[k] = L.marker(w.at, { icon: icon(), title: w.name, riseOnHover: true }).on('click', w.click).addTo(m)
      else if (last.current[k] !== key) marks.current[k].setIcon(icon())
      last.current[k] = key
    }
  }, [snap, metric, hosp, far])
  function all(m: L.Map, anim = false) { const b: L.LatLngBoundsExpression = [[35.9, 25.9], [42.1, 44.8]]; if (anim) m.flyToBounds(b, { duration: 1 }); else m.fitBounds(b) }
  function fly(m: L.Map, c: string) { const l = CFG.hospitals.filter(h => h.city === c); if (l.length === 1) m.flyTo([l[0].lat, l[0].lon], 12, { duration: 1.2 }); else m.flyToBounds(L.latLngBounds(l.map(h => [h.lat, h.lon] as LL)), { duration: 1.2, maxZoom: 13, ...(m.getSize().x < 560 ? { padding: [70, 80] } : { padding: [150, 90] }) }) }
  return <div className="map"><div ref={el} className="mapbox" role="application" aria-label="Türkiye hastane yoğunluk haritası" /><div className="mapbtns"><button onClick={() => { const c = HOSP[hosp].city; if (city !== c) onCity(c); else fly(map.current!, c) }}>{HOSP[hosp].city}</button><button onClick={() => { onCity(''); all(map.current!, true) }}>Tüm Türkiye</button></div></div>
}
