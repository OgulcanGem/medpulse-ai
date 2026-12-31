import { useMemo } from 'react'
import Chart, { tip } from '../ui/Chart'
import { Occ, Stage, Stat } from '../ui/bits'
import { dname } from '../config'
import { useStore } from '../store'
export default function Akis() {
  const snap = useStore(s => s.snap)!, h = snap.hospitals[useStore(s => s.hosp)], top = h.flows.slice(0, 16), key = top.map(f => f.from + f.to + f.n).join()
  const option = useMemo(() => { const L = [...new Set(top.map(f => f.from))], R = [...new Set(top.map(f => f.to))]; return {
    tooltip: { ...tip, formatter: (p: { dataType: string; data: { source: string; target: string; value: number }; name: string; value: number }) => p.dataType === 'edge' ? `${dname(p.data.source.slice(2))} → ${dname(p.data.target.slice(2))}<br><b>${p.data.value}</b> hasta` : `${dname(p.name.slice(2))}<br><b>${p.value}</b> hasta` },
    series: [{ type: 'sankey', left: 4, right: 4, top: 8, bottom: 8, nodeWidth: 12, nodeGap: 14, draggable: false, layoutIterations: 40, data: [...L.map(k => ({ name: 'a:' + k, itemStyle: { color: '#0c4f4a' }, label: { position: 'right' } })), ...R.map(k => ({ name: 'b:' + k, itemStyle: { color: '#12938a' }, label: { position: 'left' } }))], links: top.map(f => ({ source: 'a:' + f.from, target: 'b:' + f.to, value: f.n })), lineStyle: { color: '#8fcfc3', opacity: .5, curveness: .5 }, emphasis: { focus: 'adjacency' }, label: { color: '#0c2e2c', fontSize: 13, formatter: (p: { name: string }) => dname(p.name.slice(2)) } }],
  } }, [key])
  const inc = Object.entries(h.depts).filter(([k, d]) => d.open && !['servis', 'ybu', 'ameliyathane'].includes(k)).sort((a, b) => b[1].in15 / b[1].cap15 - a[1].in15 / a[1].cap15), mx = Math.max(...inc.map(([, d]) => Math.max(d.in15, d.cap15)), 1), al = h.alerts.filter(a => a.id.startsWith('in-')), sum = h.flows.reduce((a, f) => a + f.n, 0)
  return <>
    <Stage title="Hasta akışı" text="Hangi bölümden hangi bölüme kaç hasta geçti, birazdan nerede kalabalık oluşacak. Hareketler toplu sayılır, kişi izlenmez."><div className="stats"><Stat v={sum} k="Bölümler arası geçiş, son 1 saat" /><Stat v={h.exits1h} k="Hastaneden ayrılan" /><Stat v={h.transit.reduce((a, f) => a + f.n, 0)} k="Şu an yürüyen (tahmini)" /></div></Stage>
    {al.map(a => <section key={a.id} className="card alert" role="status"><b>{a.title}</b><p>{a.text}</p><a className="btn" href="#simulasyon">Personel eklemeyi dene</a></section>)}
    <div className="grid2 wide">
      <section className="card"><h2>Son bir saatteki geçişler</h2><p className="muted">Solda çıkılan, sağda gidilen bölüm. Kalınlık hasta sayısını gösterir.</p><Chart option={option} height={480} label="Bölümler arası hasta geçişleri" /></section>
      <section className="card"><h2>Önümüzdeki 15 dakika</h2><p className="muted">Beklenen hasta, bölümün 15 dakikada bakabileceği sayıyı (dikey çizgi) aşarsa kuyruk büyür.</p><ul className="flow">{inc.map(([k, d]) => <li key={k}><span>{dname(k)}</span><i><u className={d.in15 > d.cap15 ? 'over' : ''} style={{ width: `${d.in15 / mx * 100}%` }} /><s style={{ left: `${Math.min(99.4, d.cap15 / mx * 100)}%` }} /></i><b>{Math.round(d.in15)}<small>/{Math.round(d.cap15)}</small></b></li>)}</ul></section>
    </div>
    <section className="card"><h2>En yoğun geçişler</h2><div className="scroll"><table><thead><tr><th>Çıkılan</th><th>Gidilen</th><th className="r">Son 1 saat</th><th>Gidilen bölümün doluluğu</th></tr></thead><tbody>{h.flows.slice(0, 8).map(f => <tr key={f.from + f.to}><td>{dname(f.from)}</td><td>{dname(f.to)}</td><td className="r">{f.n} hasta</td><td><Occ v={h.depts[f.to].occ} /></td></tr>)}</tbody></table></div></section>
  </>
}
