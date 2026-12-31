import { useEffect, useMemo, useState } from 'react'
import Chart, { axis, tip } from '../ui/Chart'
import { Occ, Stage, Stat } from '../ui/bits'
import { dname } from '../config'
import { num, pct } from '../level'
import { send, useStore, whatIf } from '../store'
import type { WhatIfCol, WhatIfRes } from '../sim/types'
export default function Simulasyon() {
  const snap = useStore(s => s.snap)!, id = useStore(s => s.hosp), pick = useStore(s => s.dept), h = snap.hospitals[id]
  const opts = Object.keys(h.depts).filter(k => k !== 'servis' && k !== 'ybu'), [dept, setD] = useState(pick && opts.includes(pick) ? pick : 'kan'), [ch, setCh] = useState<Record<string, number>>({}), [min, setMin] = useState(60), [res, setRes] = useState<{ r: WhatIfRes; dept: string; ch: Record<string, number>; min: number } | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const cur = opts.includes(dept) ? dept : 'acil', d = h.depts[cur], delta = ch[cur] ?? 0, bump = (n: number) => setCh(c => ({ ...c, [cur]: Math.max(1 - d.staff, Math.min(12, (c[cur] ?? 0) + n)) }))
  useEffect(() => { setRes(null); setCh({}) }, [id])
  const run = async (dp = cur, c = ch, m = min) => { setBusy(true); setErr(''); await new Promise(r => setTimeout(r, 30)); try { setRes({ r: await whatIf({ hosp: id, dept: dp, changes: Object.fromEntries(Object.entries(c).filter(([, n]) => n)), minutes: m }), dept: dp, ch: c, min: m }) } catch (e) { setErr(e instanceof Error ? e.message : 'Hesaplanamadı') } setBusy(false) }
  const preset = () => { send({ type: 'scenario', hosp: id, kind: 'kan' }); setD('kan'); setCh({ kan: 2 }); setTimeout(() => void run('kan', { kan: 2 }, 60), 400) }
  const tight = opts.filter(k => h.depts[k].open).sort((a, b) => h.depts[b].occ60 - h.depts[a].occ60)[0], changed = Object.entries(ch).filter(([, n]) => n)
  const option = useMemo(() => res && ({ grid: { left: 44, right: 16, top: 32, bottom: 44 }, legend: { top: 0, left: 0, itemWidth: 18, itemHeight: 3, icon: 'rect', textStyle: { color: '#47635f', fontSize: 13 } }, tooltip: { ...tip, trigger: 'axis', valueFormatter: (v: number) => `${Math.round(v)} kişi` }, xAxis: { type: 'category', boundaryGap: false, data: res.r.series.map(s => s.t), name: 'dakika', nameLocation: 'middle', nameGap: 28, nameTextStyle: { color: '#47635f', fontSize: 13 }, ...axis, splitLine: { show: false } }, yAxis: { type: 'value', ...axis, axisLine: { show: false } }, series: [{ name: 'Değişiklik yok', type: 'line', showSymbol: false, data: res.r.series.map(s => +s.base.toFixed(1)), lineStyle: { width: 2.5, color: '#7d8f8c', type: [6, 5] }, itemStyle: { color: '#7d8f8c' } }, { name: 'Değişiklikle', type: 'line', showSymbol: false, data: res.r.series.map(s => +s.sim.toFixed(1)), lineStyle: { width: 3, color: '#12938a' }, itemStyle: { color: '#12938a' } }] }), [res])
  const rows: [string, (c: WhatIfCol) => string, (c: WhatIfCol) => number][] = [['Ortalama bekleme', c => `${Math.round(c.wait)} dk`, c => c.wait], ['Saatlik işlem', c => num(c.perHour), c => -c.perHour], ['Alan yoğunluğu', c => pct(c.occ), c => c.occ], ['Bekleyen hasta', c => num(c.waiting), c => c.waiting]]
  return <>
    <Stage title="Kapasite simülasyonu" text="Canlı durumun kopyası alınır, değişikliğin olduğu ve olmadığı iki gelecek yan yana çalıştırılır."><div className="demo"><button className="btn big" onClick={() => send({ type: 'add', hosp: id, n: 100 })}>100 yeni hasta ekle</button><div>{([['kaza', 'Trafik kazası'], ['grip', 'Grip dalgası'], ['mr', 'Radyoloji arızası']] as const).map(([k, n]) => <button key={k} className="ghost" disabled={k === 'mr' && !h.depts.radyoloji} onClick={() => send({ type: 'scenario', hosp: id, kind: k })}>{n}</button>)}</div>{snap.log.filter(l => l.hosp === id)[0] && <p aria-live="polite">Son olay: {snap.log.filter(l => l.hosp === id)[0].text}</p>}</div></Stage>
    <div className="grid2 sim">
      <section className="card">
        <h2>Ne değişsin?</h2>
        <label className="fld">Bölüm<select id="sim-bolum" value={cur} onChange={e => { setD(e.target.value) }}>{opts.map(k => <option key={k} value={k}>{dname(k)}</option>)}</select></label>
        <div className="strip mini"><Stat v={d.waiting} k="Bekleyen" /><Stat v={pct(d.occ)} k="Doluluk" /><Stat v={d.staff} k={cur === 'acil' ? 'Doktor' : 'Personel'} /></div>
        <div className="fld">{cur === 'acil' ? 'Doktor' : 'Personel'} değişikliği<div className="step lg"><button aria-label="Azalt" onClick={() => bump(-1)}>−</button><output>{delta > 0 ? '+' : ''}{delta}</output><button aria-label="Artır" onClick={() => bump(1)}>+</button></div></div>
        <label className="fld">Ne kadar ileriye bakalım<select id="sim-sure" value={min} onChange={e => setMin(+e.target.value)}><option value={30}>30 dakika</option><option value={60}>1 saat</option><option value={120}>2 saat</option><option value={180}>3 saat</option></select></label>
        {changed.length > 0 && <p className="muted">Denenecek: {changed.map(([k, n]) => `${dname(k)} ${n > 0 ? '+' : ''}${n}`).join(', ')} <button className="link" onClick={() => setCh({})}>Temizle</button></p>}
        <button className="btn" disabled={busy || !changed.length} onClick={() => void run()}>{busy ? 'Hesaplanıyor' : 'Simülasyonu çalıştır'}</button>
        <div className="hints"><button className="ghost dark" onClick={preset} disabled={!h.depts.kan}>Örnek: kan alma yoğunluğu, +2 personel</button>{tight && <button className="ghost dark" onClick={() => { setD(tight); setCh({ [tight]: 2 }); void run(tight, { [tight]: 2 }) }}>Öneri: {dname(tight)} için +2 {tight === 'acil' ? 'doktor' : 'personel'}</button>}</div>
        {err && <p className="err" role="alert">{err}</p>}
      </section>
      <section className="card" aria-live="polite">{res && option ? <>
        <h2>{dname(res.dept)}: {res.min} dakika sonra bekleyen {num(res.r.base.waiting)} yerine {num(res.r.sim.waiting)}</h2>
        <table className="cmp"><thead><tr><th>Gösterge</th><th className="r">Şu an</th><th className="r">Değişiklik yok</th><th className="r">Değişiklikle</th></tr></thead><tbody>{rows.map(([n, f, g]) => <tr key={n}><td>{n}</td><td className="r">{f(res.r.now)}</td><td className="r">{f(res.r.base)}</td><td className={'r ' + (g(res.r.sim) < g(res.r.base) ? 'good' : '')}><b>{f(res.r.sim)}</b></td></tr>)}</tbody></table>
        <h3>Bekleyen hasta</h3><Chart option={option} height={230} label="Bekleyen hasta sayısı, değişiklikli ve değişikliksiz" />
        <p className="foot"><button className="btn" onClick={() => { Object.entries(res.ch).forEach(([k, n]) => n && send({ type: 'staff', hosp: id, dept: k, delta: n })); setCh({}); setRes(null) }}>Canlı hastaneye uygula</button><span className="muted">Her senaryo {res.r.runs} kez çalıştırıldı, ortalaması gösteriliyor.</span></p>
      </> : <div className="empty"><h2>Sonuç burada görünecek</h2><p>Bir bölüm seç, personel sayısını değiştir ve çalıştır. Hızlı başlamak için soldaki kan alma örneğini aç.</p></div>}</section>
    </div>
    {res && <section className="card"><h2>Diğer bölümlere etkisi</h2><ul className="oth">{res.r.others.filter(o => o.dept !== res.dept).sort((a, b) => Math.abs(b.sim - b.base) - Math.abs(a.sim - a.base)).slice(0, 6).map(o => <li key={o.dept}><span>{dname(o.dept)}</span><Occ v={o.sim} /><small>değişiklik olmasa {pct(o.base)}</small></li>)}</ul></section>}
  </>
}
