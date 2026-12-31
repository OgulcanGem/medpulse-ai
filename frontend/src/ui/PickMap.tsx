import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { CFG } from '../config'
import { drawBase } from './CityMap'
/** Yeni hastanenin yerini haritaya dokunarak seçtirir. */
export default function PickMap({ pos, center, onPick }: { pos: [number, number] | null; center: [number, number]; onPick: (p: [number, number]) => void }) {
  const el = useRef<HTMLDivElement>(null), map = useRef<L.Map>(null), mark = useRef<L.CircleMarker>(null), cb = useRef(onPick); cb.current = onPick
  useEffect(() => {
    const m = map.current = L.map(el.current!, { zoomControl: false, minZoom: 5, maxZoom: 16, zoomSnap: .25, preferCanvas: true }).setView(pos ?? [39, 35.3], 9); m.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>')
    L.control.zoom({ position: 'bottomright', zoomInTitle: 'Yakınlaştır', zoomOutTitle: 'Uzaklaştır' }).addTo(m); const stop = drawBase(m); m.createPane('isaret').style.zIndex = '460'
    for (const h of CFG.hospitals) L.circleMarker([h.lat, h.lon], { pane: 'isaret', radius: 6, color: '#fff', weight: 2, fillColor: '#47635f', fillOpacity: 1 }).bindTooltip(document.createTextNode(h.short) as unknown as HTMLElement).addTo(m)
    m.on('click', e => cb.current([+e.latlng.lat.toFixed(5), +e.latlng.lng.toFixed(5)]))
    const ro = new ResizeObserver(() => m.invalidateSize()); ro.observe(el.current!); return () => { stop(); ro.disconnect(); m.remove(); map.current = null; mark.current = null }
  }, [])
  useEffect(() => { if (center) map.current?.setView(center, 9.5) }, [center])
  useEffect(() => { mark.current?.remove(); mark.current = null; if (pos && map.current) mark.current = L.circleMarker(pos, { pane: 'isaret', radius: 11, color: '#fff', weight: 4, fillColor: '#d8303c', fillOpacity: 1 }).addTo(map.current) }, [pos])
  return <div ref={el} className="pickmap" role="application" aria-label="Yeni hastanenin yeri" />
}
