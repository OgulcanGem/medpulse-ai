import { lazy, Suspense, useEffect, useState } from 'react'
import { DEPTS, dname, planOf } from '../config'
import { num, pct } from '../level'
import { send, setDept, useStore } from '../store'
import { Meter, Occ, Stage, Stat } from '../ui/bits'
const Twin = lazy(() => import('../three/Twin'))
export default function Ikiz() {
  const snap = useStore(s => s.snap)!, id = useStore(s => s.hosp), dept = useStore(s => s.dept), role = useStore(s => s.role), h = snap.hospitals[id], plan = planOf(id), R = plan.rooms, [floor, setFloor] = useState<number | null>(null), [flat, setFlat] = useState(false)
  useEffect(() => { if (dept && floor !== null && R[dept].floor !== floor) setFloor(R[dept].floor) }, [dept])
  useEffect(() => setFloor(null), [id])
  const d = dept ? h.depts[dept] : null, list = Object.keys(DEPTS).filter(k => h.depts[k] && R[k] && (floor === null || R[k].floor === floor)), walking = h.transit.reduce((a, x) => a + x.n, 0)
  return <>
    <Stage title="Canlı dijital ikiz" text={`${plan.name} modeli. Katları gez, bir bölüme dokun, kalabalığın nerede biriktiğini gör. Renkler alan doluluğuyla birlikte değişir.`}><div className="stats"><Stat v={pct(h.occ)} k="Genel doluluk" /><Stat v={num(h.active)} k="Aktif hasta" /><Stat v={pct(h.edOcc)} k="Acil servis" /></div></Stage>
    <div className="twinrow">
      <div className="twinbox">
        <div className="twinbar"><div className="seg" role="group" aria-label="Kat seçimi"><button aria-pressed={floor === null} onClick={() => setFloor(null)}>Tüm bina</button>{plan.floors.map((f, i) => <button key={f} aria-pressed={floor === i} onClick={() => { setFloor(i); setDept(null) }}>{f}</button>)}</div><div className="seg" role="group" aria-label="Görünüm"><button aria-pressed={!flat} onClick={() => setFlat(false)}>3B</button><button aria-pressed={flat} onClick={() => setFlat(true)}>2B plan</button></div></div>
        <Suspense fallback={<div className="twin"><p className="load">3D görünüm açılıyor</p></div>}><Twin key={plan.glb} plan={plan} floor={floor} flat={flat} /></Suspense>
        <p className="key"><span><i className="man" />Ölçülen: bekleyen hasta</span><span><i className="man in" />Ölçülen: işlemdeki hasta</span><span><i className="man est" />Tahmini: koridorda yürüyen hasta</span>{role === 'yonetim' && <span>Şu an bölümler arasında yaklaşık {walking} kişi</span>}</p>
      </div>
      <aside className="card side">
        {d && dept ? <div className="detail" aria-live="polite">
          <button className="back" onClick={() => setDept(null)}>Tüm bölümler</button>
          <h2>{dname(dept)}</h2><p className="muted">{plan.floors[R[dept].floor]}</p>
          <div className="bigocc"><Occ v={d.occ} /><Meter v={d.occ} /></div>
          <dl><dt>Bekleyen</dt><dd>{d.waiting}</dd><dt>İşlemde</dt><dd>{num(d.inService)}</dd>{d.waitOcc > 0 && <><dt>Bekleme salonu</dt><dd>{pct(d.waitOcc)} dolu</dd></>}<dt>Tahmini bekleme</dt><dd>{d.open ? d.avgWait ? `${Math.max(1, Math.round(d.avgWait))} dk` : 'Yok' : 'Kapalı'}</dd><dt>1 saat sonra doluluk</dt><dd>{pct(d.occ60)}</dd>
            {role === 'yonetim' && <><dt>Saatlik işlem kapasitesi</dt><dd>{num(d.perHour)}</dd><dt>15 dk içinde beklenen</dt><dd>{Math.round(d.in15)} hasta</dd><dt>Personel</dt><dd className="step"><button aria-label="Bir personel azalt" onClick={() => send({ type: 'staff', hosp: id, dept, delta: -1 })} disabled={d.staff <= 1}>−</button>{d.staff}<button aria-label="Bir personel ekle" onClick={() => send({ type: 'staff', hosp: id, dept, delta: 1 })}>+</button></dd></>}</dl>
          {role === 'yonetim' && <a className="btn" href="#simulasyon">Bu bölümü simüle et</a>}
          {dept === 'acil' && <p className="muted">Acil hastalar doluluğa göre değil, tıbbi önceliğe göre alınır.</p>}
        </div> : <><h2>{floor === null ? 'Bölümler' : plan.floors[floor]}</h2><table className="depts"><thead><tr><th>Bölüm</th><th className="r">Bekleyen</th><th className="r">İşlemde</th><th>Doluluk</th></tr></thead><tbody>{list.map(k => <tr key={k}><td><button className="link" onClick={() => setDept(k)}>{dname(k)}</button></td><td className="r">{h.depts[k].waiting}</td><td className="r">{h.depts[k].inService}</td><td><Occ v={h.depts[k].occ} /></td></tr>)}</tbody></table></>}
      </aside>
    </div>
  </>
}
