import { useMemo, useState } from 'react'
import { HOSP, dname, near } from '../config'
import { at, hourOf, PARTS, partOf, useHours } from '../hourly'
import { clock, level, LEVELS, pct } from '../level'
import { setHosp, useStore } from '../store'
import { Dot, Meter, Occ, Stage } from '../ui/bits'
export default function Saatler() {
  const snap = useStore(s => s.snap)!, id = useStore(s => s.hosp), h = snap.hospitals[id], [dept, setK] = useState('genel'), [hr, setHr] = useState<number | null>(null), { all, bad } = useHours(id), rows = all[id]
  const k = dept === 'genel' || h.depts[dept] ? dept : 'genel', name = k === 'genel' ? 'Hastane geneli' : dname(k), i = !rows || hr === null ? 0 : Math.max(0, rows.findIndex((r, j) => j > 0 && hourOf(r.t) === hr)), row = rows?.[i], v = row ? at(row, k) : null
  const parts = useMemo(() => !rows ? [] : PARTS.map(([n, a, b]) => { const l = rows.slice(1).filter(r => hourOf(r.t) >= a && hourOf(r.t) < b).map(r => ({ t: r.t, v: at(r, k) })).filter((x): x is { t: number; v: number } => x.v !== null), s = [...l].sort((x, y) => x.v - y.v); return { n, a, b, avg: l.length ? l.reduce((q, x) => q + x.v, 0) / l.length : null, lo: s[0], hi: s.at(-1) } }), [rows, k])
  const top = rows ? Math.max(1.2, ...rows.map(r => at(r, k) ?? 0)) : 1.2, when = i ? `Saat ${clock(row!.t)}` : 'Şu an', next = rows && row && new Date(row.t).getDate() !== new Date(rows[0].t).getDate()
  const cmp = near(id).map(c => { const q = all[c.id]; const r = q && (i ? q.find((x, j) => j > 0 && hourOf(x.t) === hr) : q[0]); return { c, has: k === 'genel' || !!snap.hospitals[c.id]?.depts[k], v: r ? at(r, k) : undefined } }).filter(x => x.has).sort((a, b) => (a.v ?? 9) - (b.v ?? 9))
  return <>
    <Stage title={!rows ? 'Saatlik tahmin hesaplanıyor' : v === null ? `${when} ${name.toLocaleLowerCase('tr')} kapalı` : `${when} için ${i ? 'tahmin' : 'doluluk'} ${pct(v)}, ${level(v).name.toLocaleLowerCase('tr')}`} text={`${HOSP[id].name}, ${name.toLocaleLowerCase('tr')}. Bir saat seç, o saatte beklenen yoğunluğu gör.`} />
    <section className="card hours">
      <div className="hhead"><h2>Sonraki 24 saat</h2><label className="fld">Bölüm<select id="bolum" value={k} onChange={e => setK(e.target.value)}><option value="genel">Hastane geneli</option>{Object.keys(h.depts).map(d => <option key={d} value={d}>{dname(d)}</option>)}</select></label></div>
      {!rows ? <p className="muted">{bad ? 'Tahmin alınamadı, birazdan yeniden denenecek.' : 'Önümüzdeki 24 saat simüle ediliyor.'}</p> : <>
        <div className="hbars" role="group" aria-label={`${name}, saat saat tahmini doluluk`}><span className="cap" style={{ bottom: `calc(26px + (100% - 48px) * ${1 / top})` }}>Kapasite</span>
          {rows.map((r, j) => { const x = at(r, k); return <button key={r.t} aria-pressed={i === j} aria-label={`${j ? clock(r.t) : 'Şu an'}: ${x === null ? 'kapalı' : `${pct(x)}, ${level(x).name}`}`} onClick={() => setHr(j ? hourOf(r.t) : null)}><b>{x === null ? 'Kapalı' : pct(x)}</b><i style={x === null ? { height: 6 } : { height: `calc((100% - 48px) * ${x / top})`, background: level(x).color }} className={x === null ? 'off' : ''} /><span>{j ? String(hourOf(r.t)).padStart(2, '0') : 'Şimdi'}</span></button> })}</div>
        <label className="slide"><span>Saat</span><input id="saat" type="range" min={0} max={rows.length - 1} value={i} onChange={e => { const j = +e.target.value; setHr(j ? hourOf(rows[j].t) : null) }} aria-valuetext={i ? clock(row!.t) : 'Şu an'} /><b>{i ? clock(row!.t) : 'Şu an'}{next && <small>yarın</small>}</b></label>
        <ul className="scale" aria-label="Yoğunluk renkleri">{LEVELS.map((l, j) => <li key={l.key}><i style={{ background: l.color }} />{l.name} <small>{j === 3 ? '%85 ve üzeri' : `%${Math.round(l.max * 100)} altı`}</small></li>)}</ul></>}
      {k === 'acil' && <p className="warnline"><b>Acil durumda saat seçme.</b> Hemen 112’yi ara ya da en yakın acil servise git. Bu tahmin yalnızca hastanelerin hazırlığı içindir.</p>}
    </section>
    {rows && <div className="grid2">
      <section className="card"><h2>Günün bölümleri</h2><table><thead><tr><th>Zaman</th><th>Ortalama</th><th>En sakin</th><th>En yoğun</th></tr></thead><tbody>{parts.map(p => <tr key={p.n} className={row && i && partOf(row.t) === p.n ? 'sel' : ''}><td><b>{p.n}</b><small className="blk">{String(p.a).padStart(2, '0')}:00 ile {p.b}:00</small></td>{p.avg === null ? <td colSpan={3} className="muted">Kapalı</td> : <><td><Occ v={p.avg} /></td><td>{clock(p.lo!.t)} <small>{pct(p.lo!.v)}</small></td><td>{clock(p.hi!.t)} <small>{pct(p.hi!.v)}</small></td></>}</tr>)}</tbody></table></section>
      <section className="card"><h2>{i ? `${clock(row!.t)} için yakındaki hastaneler` : 'Yakındaki hastaneler, şu an'}</h2><ul className="cmp">{cmp.map(({ c, v }) => <li key={c.id} className={c.id === id ? 'on' : ''}><button className="link" onClick={() => setHosp(c.id)}>{c.short}<small>{c.city}</small></button>{v === undefined ? <small>hesaplanıyor</small> : v === null ? <small>Kapalı</small> : <><Meter v={v} label={c.short} /><span><Dot v={v} /><b>{pct(v)}</b></span></>}</li>)}</ul></section>
    </div>}
    <p className="card muted">Tahmin, seçili hastanenin şu anki durumunun 24 saat ileriye simüle edilmesiyle hesaplanır ve her 20 dakikada yenilenir. Acil servisin ilk üç saatinde XGBoost modeli de kullanılır. Saat ilerledikçe belirsizlik artar.</p>
  </>
}
