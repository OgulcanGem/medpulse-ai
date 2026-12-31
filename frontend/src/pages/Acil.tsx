import ForecastChart from '../ui/ForecastChart'
import { Meter, Occ, Stage, Stat } from '../ui/bits'
import { near } from '../config'
import { LEVELS, level, pct } from '../level'
import { setHosp, useStore } from '../store'
const TRI = [['red', 'Kırmızı alan', 'Hemen müdahale'], ['yellow', 'Sarı alan', 'Öncelikli muayene'], ['green', 'Yeşil alan', 'Ayaktan muayene']] as const
export default function Acil() {
  const snap = useStore(s => s.snap)!, h = snap.hospitals[useStore(s => s.hosp)], role = useStore(s => s.role), e = h.ed, d = h.depts.acil
  return <>
    <Stage title="Acil servis" text="Alan doluluğu ile tıbbi triyaj ayrı ayrı gösterilir. Biri yerin kalabalığını, diğeri hastanın aciliyetini anlatır." ><div className="stats"><Stat v={e.active} k="Toplam aktif hasta" /><Stat v={e.triage} k="Triyaj bekleyen" /><Stat v={d.avgWait ? `${Math.round(d.avgWait)} dk` : 'Yok'} k="Ortalama bekleme" /></div></Stage>
    <div className="grid2">
      <section className="card">
        <h2>Alan doluluğu</h2>
        <div className="gauge"><b style={{ color: '#0c2e2c' }}>{pct(h.edOcc)}</b><Occ v={h.edOcc} /></div>
        <div className="ruler"><div>{LEVELS.map((l, i) => <i key={l.key} style={{ background: l.color, flex: (i === 3 ? 1.3 : l.max) - (i ? LEVELS[i - 1].max : 0) }} />)}</div><span style={{ left: `${Math.min(1, h.edOcc / 1.3) * 100}%` }} /></div>
        <p className="ends"><span>Boş</span><span style={{ left: `${100 / 1.3}%` }}>Kapasite</span></p>
        <p className="muted">{h.edOcc >= 1 ? 'Planlanan kapasitenin üzerinde hasta var.' : `Kapasiteye kadar yaklaşık ${Math.max(0, Math.round(e.active / h.edOcc - e.active))} kişilik yer kaldı.`} {level(h.edOcc).key === 'full' ? 'Beklemeler uzayabilir.' : ''}</p>
        <div className="rivals"><h3>Diğer acil servisler</h3><ul className="bars">{near(h.id, 6).filter(x => x.id !== h.id).map(x => <li key={x.id}><button className="link" onClick={() => setHosp(x.id)}>{x.short}</button><Meter v={snap.hospitals[x.id].edOcc} label={x.short} /><b>{pct(snap.hospitals[x.id].edOcc)}</b></li>)}</ul></div>
      </section>
      <section className="card">
        <h2>Tıbbi triyaj</h2>
        <div className="bands">{TRI.map(([k, n, t]) => <div key={k} className={'band ' + k}><b>{e[k]}</b><span>{n}<small>{t}</small></span></div>)}<div className="band none"><b>{e.triage}</b><span>Triyaj bekleyen<small>Henüz değerlendirilmedi</small></span></div></div>
        <p className="muted">Hastalar tıbbi önceliğe göre alınır. Sistem yoğunluğa bakarak tedaviyi erteleme önerisinde bulunmaz.</p>
      </section>
    </div>
    {role === 'yonetim' ? <section className="card strip"><Stat v={`${e.beds}/${e.bedsTotal}`} k="Müşahede yatağı" sub={`${e.bedsTotal - e.beds} boş yatak`} /><Stat v={e.doctors} k="Aktif doktor" sub={`Doktor başına ${(e.active / e.doctors).toFixed(1).replace('.', ',')} hasta`} /><Stat v={e.nurses} k="Aktif hemşire" sub={`Hemşire başına ${(e.active / e.nurses).toFixed(1).replace('.', ',')} hasta`} /><Stat v={e.in1h} k="Son 1 saatte gelen" /><Stat v={e.out1h} k="Son 1 saatte çıkan" sub={e.in1h > e.out1h ? `Fark: ${e.in1h - e.out1h} hasta birikti` : `Fark: ${e.out1h - e.in1h} hasta azaldı`} /></section>
      : <p className="onscene">Yatak ve personel ayrıntıları yalnızca hastane yönetimi görünümünde açıktır.</p>}
    <section className="card"><h2>Son üç saat ve sonraki üç saat</h2><ForecastChart h={h} t={snap.t} /></section>
  </>
}
