import { useState } from 'react'
import CityMap from '../ui/CityMap'
import { Occ } from '../ui/bits'
import { CFG, HOSP, cityList } from '../config'
import { LEVELS, num } from '../level'
import { setHosp, useStore } from '../store'
export default function Harita() {
  const [metric, setMetric] = useState<'occ' | 'edOcc'>('occ'), [city, setCity] = useState('')
  const snap = useStore(s => s.snap)!, sel = useStore(s => s.hosp)
  const rows = CFG.hospitals.filter(h => !city || h.city === city).sort((a, b) => snap.hospitals[b.id][metric] - snap.hospitals[a.id][metric]), quiet = [...rows].sort((a, b) => snap.hospitals[a.id].edOcc - snap.hospitals[b.id].edOcc)[0]
  return <div className="home">
    <header className="hero"><h1>Hastanenin nabzını anlık takip et</h1>
      <p>Türkiye’nin {cityList().length} şehrinden {CFG.hospitals.length} hastanenin genel ve acil yoğunluğu, kapasite kullanımı ve önümüzdeki üç saatin tahmini tek ekranda.</p></header>
    <div className="intro">
      <div className="card list">
        <div className="seg" role="group" aria-label="Harita ölçütü"><button aria-pressed={metric === 'occ'} onClick={() => setMetric('occ')}>Genel yoğunluk</button><button aria-pressed={metric === 'edOcc'} onClick={() => setMetric('edOcc')}>Acil yoğunluğu</button></div>
        <label className="fld city"><span className="sr">Şehir</span><select id="sehir" value={city} onChange={e => { const c = e.target.value; setCity(c); if (c && HOSP[sel].city !== c) setHosp(CFG.hospitals.find(h => h.city === c)!.id) }}><option value="">Bütün şehirler</option>{cityList().map(c => <option key={c}>{c}</option>)}</select></label>
        <div className="rows"><table><thead><tr><th>Hastane</th><th>Genel</th><th>Acil</th><th className="r">Aktif hasta</th></tr></thead><tbody>
          {rows.map(h => { const s = snap.hospitals[h.id]; return <tr key={h.id} className={sel === h.id ? 'on' : ''}><td><button className="link" onClick={() => setHosp(h.id)}>{h.short}</button><small>{h.city}, {h.district}</small></td><td><Occ v={s.occ} /></td><td><Occ v={s.edOcc} /></td><td className="r">{num(s.active)}</td></tr> })}
        </tbody></table></div>
        <p className="foot"><a className="btn" href="#ikiz">{HOSP[sel].short}: dijital ikizi aç</a></p>
      </div>
      <p className="note">{city || 'Türkiye'} genelinde acil servisi şu an en sakin hastane: <b>{quiet.name}</b>. Acil durumda 112’yi arayın. Bütün sayılar simülasyon verisidir.</p>
    </div>
    <div className="mapwrap"><CityMap metric={metric} city={city} onCity={setCity} /><ul className="scale" aria-label="Yoğunluk renkleri">{LEVELS.map((l, i) => <li key={l.key}><i style={{ background: l.color }} />{l.name} <small>{i === 3 ? '%85 ve üzeri' : `%${Math.round(l.max * 100)} altı`}</small></li>)}</ul></div>
  </div>
}
