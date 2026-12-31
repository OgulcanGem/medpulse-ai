import { useState } from 'react'
import { CFG, HOSP, dname, type PlanId } from '../config'
import { num, pct } from '../level'
import { newId } from '../sim/hospital'
import { send, setHosp, useStore } from '../store'
import { Occ, Stage } from '../ui/bits'
import PickMap from '../ui/PickMap'
const SIZE: Record<PlanId, [number, number, string]> = { universite: [900, 300, 'Dört kat, iki kanat'], sehir: [1000, 300, 'Üç geniş kat, orta avlu'], ilce: [300, 40, 'İki katlı, küçük bina'] }
export default function Hastaneler() {
  const snap = useStore(s => s.snap)!, [plan, setPlan] = useState<PlanId>('ilce'), rooms = Object.keys(CFG.plans[plan].rooms), [off, setOff] = useState<string[]>([]), [cap, setCap] = useState(300), [occ, setOcc] = useState(50), [city, setCity] = useState('Van'), [dist, setDist] = useState(''), [pos, setPos] = useState<[number, number] | null>(CFG.cities.Van), [name, setName] = useState(''), [done, setDone] = useState<string | null>(null), [err, setErr] = useState('')
  const lock = CFG.hospitals.filter(h => h.custom).length >= 20, min = SIZE[plan][1]
  const choose = (p: PlanId) => { setPlan(p); setCap(SIZE[p][0]) }
  function add(e: React.FormEvent) {
    e.preventDefault(); const n = name.trim(); if (!n) return setErr('Hastanenin adını yaz.'); if (CFG.hospitals.some(h => h.name.toLocaleLowerCase('tr') === n.toLocaleLowerCase('tr'))) return setErr('Bu adda bir hastane zaten var.'); if (!pos) return setErr('Haritadan yer seç.')
    const id = newId(n); send({ type: 'hospital', form: { id, name: n, city, district: dist.trim() || 'Merkez', plan, lat: pos[0], lon: pos[1], capacity: Math.max(min, cap), occ: occ / 100, depts: rooms.filter(k => !off.includes(k)) } }); setErr(''); setName(''); setDone(id)
  }
  const made = done && snap.hospitals[done] && HOSP[done]
  return <>
    <Stage title="Yeni bir hastane ekle" text="Türkiye’nin 81 ilinden birini seç, bina tipini, yerini ve bölümlerini belirle. Hastane hemen haritaya, dijital ikize, tahminlere ve asistana eklenir." />
    {made && <section className="card added" role="status"><p><b>{made.name}</b> eklendi. Şu an {num(snap.hospitals[made.id].active)} aktif hastayla çalışıyor.</p><span className="foot"><a className="btn" href="#ikiz" onClick={() => setHosp(made.id)}>Dijital ikizi aç</a><a className="btn" href="#harita" onClick={() => setHosp(made.id)}>Haritada gör</a></span></section>}
    <form className="card hform" onSubmit={add}>
      <fieldset className="plans"><legend>Bina tipi</legend>{(Object.keys(CFG.plans) as PlanId[]).map(p => <label key={p} className={plan === p ? 'on' : ''}><input type="radio" name="plan" checked={plan === p} onChange={() => choose(p)} /><img src={`models/${p}.webp`} alt="" width={480} height={270} loading="lazy" /><b>{CFG.plans[p].name}</b><small>{SIZE[p][2]}, en çok {Object.keys(CFG.plans[p].rooms).length} bölüm</small></label>)}</fieldset>
      <div className="grid2">
        <div className="fields">
          <label className="fld">Hastane adı<input id="had" value={name} maxLength={70} onChange={e => setName(e.target.value)} placeholder={`${city} Devlet Hastanesi`} /></label>
          <div className="two"><label className="fld">İl<select id="hil" value={city} onChange={e => { setCity(e.target.value); setPos(CFG.cities[e.target.value]) }}>{Object.keys(CFG.cities).map(d => <option key={d}>{d}</option>)}</select></label><label className="fld">İlçe<input id="hilce" value={dist} maxLength={40} onChange={e => setDist(e.target.value)} placeholder="Merkez" /></label></div>
          <label className="fld">Aynı anda kaç hastaya hizmet verebilir<input id="hkap" type="number" min={min} max={3000} step={10} value={cap} onChange={e => setCap(+e.target.value)} required /><small>Bu tip için en az {min}</small></label>
          <label className="rng">Başlangıç doluluğu <b>{pct(occ / 100)}</b><input id="hdol" type="range" min={10} max={110} step={5} value={occ} onChange={e => setOcc(+e.target.value)} /></label>
        </div>
        <div className="place2"><p className="lab">Yeri <small>Değiştirmek için haritaya dokun</small></p><PickMap pos={pos} center={CFG.cities[city]} onPick={setPos} /></div>
      </div>
      <fieldset className="checks"><legend>Bölümler</legend>{rooms.map(k => <label key={k}><input type="checkbox" disabled={k === 'acil'} checked={k === 'acil' || !off.includes(k)} onChange={e => setOff(o => e.target.checked ? o.filter(x => x !== k) : [...o, k])} />{dname(k)}</label>)}</fieldset>
      {err && <p className="err" role="alert">{err}</p>}
      <p className="foot"><button className="btn" disabled={lock}>Hastaneyi ekle</button><small>{lock ? 'En çok 20 hastane eklenebilir.' : 'Personel, yatak ve hasta akışı sayıları seçtiğin tip ve kapasiteden hesaplanır.'}</small></p>
    </form>
    <section className="card"><h2>Kayıtlı hastaneler</h2><div className="scroll"><table><thead><tr><th>Hastane</th><th>Bina tipi</th><th className="r">Bölüm</th><th>Doluluk</th><th /></tr></thead><tbody>{CFG.hospitals.map(h => <tr key={h.id}><td><b>{h.name}</b><small className="blk">{h.city}, {h.district}</small></td><td>{CFG.plans[h.plan].name}</td><td className="r">{Object.keys(h.depts).length}</td><td>{snap.hospitals[h.id] && <Occ v={snap.hospitals[h.id].occ} />}</td><td className="r">{h.custom ? <button className="link del" onClick={() => { if (done === h.id) setDone(null); send({ type: 'removeHospital', id: h.id }) }} aria-label={`${h.name} hastanesini kaldır`}>Kaldır</button> : <small>Hazır örnek</small>}</td></tr>)}</tbody></table></div></section>
  </>
}
