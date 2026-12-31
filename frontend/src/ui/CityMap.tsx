import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { CFG } from '../config'
import { level, pct } from '../level'
import { getState, setHosp, useStore } from '../store'
type LL = [number, number]
interface Base { province: LL[][]; lakes: LL[][]; rivers: LL[][]; highways: LL[][]; streets: LL[][][]; attribution: string }
const SIDE: Record<string, 'l' | 'rt'> = { firat: 'l', fethisekin: 'rt', kovancilar: 'l', palu: 'rt', karakocan: 'l' }
const PLACES: [string, number, number][] = [['Harput', 38.7046, 39.2555], ['Keban Barajı', 38.627, 39.47]]
export default function CityMap({ metric }: { metric: 'occ' | 'edOcc' }) {
  const el = useRef<HTMLDivElement>(null), map = useRef<L.Map>(null), marks = useRef<Record<string, L.Marker>>({}), snap = useStore(s => s.snap), hosp = useStore(s => s.hosp)
  useEffect(() => {
    const m = map.current = L.map(el.current!, { zoomControl: false, minZoom: 8, maxZoom: 17, zoomSnap: .25, scrollWheelZoom: true, preferCanvas: true, attributionControl: true }); m.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>')
    L.control.zoom({ position: 'bottomright', zoomInTitle: 'Yakınlaştır', zoomOutTitle: 'Uzaklaştır' }).addTo(m); L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(m)
    fitAll(m); let dead = false
    fetch('basemap.json').then(r => r.json()).then((b: Base) => {
      if (dead) return
      const rend = L.canvas({ padding: .4 }), o = { renderer: rend, interactive: false }
      L.polygon(b.province, { ...o, color: '#9db9b2', weight: 1.5, dashArray: '5 5', fillColor: '#f7faf6', fillOpacity: 1 }).addTo(m)
      L.polygon(b.lakes, { ...o, stroke: false, fillColor: '#a5d8ea', fillOpacity: 1 }).addTo(m); L.polyline(b.rivers, { ...o, color: '#a5d8ea', weight: 3 }).addTo(m)
      const hw = L.polyline(b.highways, { ...o, color: '#f3c063', weight: 3 }).addTo(m)
      const st = b.streets.map((s, i) => L.polyline(s, { ...o, color: ['#f3c063', '#ffffff', '#ffffff'][i], weight: 1 })), casing = b.streets.map(s => L.polyline(s, { ...o, color: '#cbd8d2', weight: 1 }))
      const urban = L.polyline([...b.streets[1], ...b.streets[2]], { ...o, color: '#e3ebe4', weight: 9 }).addTo(m)
      const sync = () => { const z = m.getZoom(); hw.setStyle({ weight: z < 10 ? 2 : 3.5, opacity: z > 11.4 ? 0 : 1 }); urban.setStyle({ weight: z < 11 ? 5 : z < 13 ? 12 : 26 }); const w = [z < 11 ? 0 : z < 13 ? 3 : 6, z < 12 ? 0 : z < 14 ? 2.2 : 5, z < 13 ? 0 : z < 15 ? 1.6 : 4]; casing.forEach((c, i) => { if (w[i]) { c.setStyle({ weight: w[i] + 1.6 }); c.addTo(m) } else c.remove() }); st.forEach((c, i) => { if (w[i]) { c.setStyle({ weight: w[i] }); c.addTo(m) } else c.remove() }); [2, 1, 0].forEach(i => w[i] && casing[i].bringToFront()); [2, 1, 0].forEach(i => w[i] && st[i].bringToFront()) }
      m.on('zoomend', sync); sync(); m.attributionControl.addAttribution(b.attribution.replace('OpenStreetMap katkıcıları', '<a href="https://www.openstreetmap.org/copyright">OpenStreetMap katkıcıları</a>'))
      for (const [t, la, lo] of PLACES) L.marker([la, lo], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'place', html: t, iconSize: [120, 18] }) }).addTo(m)
    }).catch(() => {})
    // Sunucu kipinde ayrıntılı OpenStreetMap karoları vektör altlığın üstüne eklenir.
    if (getState().mode === 'sunucu') L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).on('tileerror', e => (e.target as L.TileLayer).remove()).addTo(m)
    for (const h of CFG.hospitals) marks.current[h.id] = L.marker([h.lat, h.lon], { icon: L.divIcon({ className: '', iconSize: [0, 0] }), title: h.name, riseOnHover: true }).on('click', () => { setHosp(h.id); m.flyTo([h.lat, h.lon], Math.max(m.getZoom(), 14), { duration: 1.1 }) }).addTo(m)
    const ro = new ResizeObserver(() => m.invalidateSize()); ro.observe(el.current!)
    return () => { dead = true; ro.disconnect(); m.remove(); marks.current = {} }
  }, [])
  useEffect(() => { for (const h of CFG.hospitals) { const s = snap?.hospitals[h.id]; if (!s) continue; const v = s[metric], l = level(v); marks.current[h.id]?.setIcon(L.divIcon({ className: 'pin ' + SIDE[h.id] + (hosp === h.id ? ' on' : ''), iconSize: [0, 0], html: `<i style="--c:${l.color};--s:${(2.6 - Math.min(1, v) * 1.7).toFixed(2)}s"></i><span><b>${pct(v)}</b><em>${h.short}</em><small>${l.name}</small></span>` })) } }, [snap, metric, hosp])
  function fitAll(m: L.Map) { m.fitBounds(L.latLngBounds(CFG.hospitals.map(h => [h.lat, h.lon] as LL)), m.getSize().x < 560 ? { paddingTopLeft: [70, 70], paddingBottomRight: [60, 30] } : { paddingTopLeft: [175, 90], paddingBottomRight: [120, 60] }) }
  return <div className="map"><div ref={el} className="mapbox" role="application" aria-label="Elazığ hastane yoğunluk haritası" /><div className="mapbtns"><button onClick={() => map.current?.flyTo([38.6845, 39.236], 13, { duration: 1 })}>Şehir merkezi</button><button onClick={() => fitAll(map.current!)}>Tüm il</button></div></div>
}
