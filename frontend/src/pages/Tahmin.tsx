import ForecastChart from '../ui/ForecastChart'
import { Occ, Stage } from '../ui/bits'
import { clock, pct } from '../level'
import { useStore } from '../store'
const H: Record<number, string> = { 30: '30 dakika sonra', 60: '1 saat sonra', 120: '2 saat sonra', 180: '3 saat sonra' }
const GROUPS: [string, string[]][] = [['Güncel ve geçmiş doluluk', ['occ', 'occ_30', 'occ_60']], ['Hasta giriş ve çıkışları', ['in1h', 'out1h']], ['Saat ve haftanın günü', ['hour_sin', 'hour_cos', 'hour2_sin', 'hour2_cos', 'dow']], ['Randevu sayıları', ['appointments']], ['Personel sayısı', ['doctors']], ['Ortalama işlem süresi', ['service_min']], ['Mevsimsel hastalık', ['flu']], ['Hava durumu', ['temp', 'rain']], ['Resmî tatiller', ['holiday']], ['Hastane büyüklüğü', ['small']]]
export default function Tahmin() {
  const snap = useStore(s => s.snap)!, h = snap.hospitals[useStore(s => s.hosp)], role = useStore(s => s.role), m = useStore(s => s.model), w = snap.weather
  const peak = h.forecast.reduce((a, b) => (b.v > a.v ? b : a), { h: 0, v: h.edOcc, e: 0 }), risk = h.alerts.find(a => a.id === 'ed-risk' || a.id === 'ed-full')
  const imp = m ? GROUPS.map(([n, f]) => [n, m.importance.reduce((a, r) => a + f.reduce((s, x) => s + r[m.features.indexOf(x)], 0), 0) / m.importance.length] as const).sort((a, b) => b[1] - a[1]) : []
  return <>
    <Stage title={peak.h ? `Acil doluluğu ${H[peak.h].replace(' sonra', '')} içinde ${pct(peak.v)} olabilir` : 'Acil yoğunluğunun azalması bekleniyor'} text="XGBoost modeli geçmiş verilerden öğrenir, her saniye güncel duruma bakıp önümüzdeki üç saati yeniden hesaplar." />
    {role === 'yonetim' && risk && <section className="card alert" role="status"><b>{risk.title}</b><p>{risk.text}</p><a className="btn" href="#simulasyon">Seçenekleri simüle et</a></section>}
    <section className="card"><h2>Acil servis doluluğu</h2><ForecastChart h={h} t={snap.t} height={360} />
      <ol className="steps"><li><span>Şu an <small>{clock(snap.t)}</small></span><b>{pct(h.edOcc)}</b><Occ v={h.edOcc} /></li>{h.forecast.map(f => <li key={f.h}><span>{H[f.h]} <small>{clock(snap.t + f.h * 6e4)}</small></span><b>{pct(f.v)}</b><Occ v={f.v} /><small>{pct(Math.max(0, f.v - f.e))} ile {pct(f.v + f.e)} arası</small></li>)}</ol></section>
    <div className="grid2">
      <section className="card"><h2>Tahmini en çok ne etkiliyor</h2><ul className="bars">{imp.map(([n, v]) => <li key={n}><span>{n}</span><i><u style={{ width: `${v / imp[0][1] * 100}%` }} /></i><b>{v < .01 ? '<%1' : pct(v)}</b></li>)}</ul><p className="muted">Şu anki koşullar: {w.temp}°C{w.rain ? w.temp <= 2 ? ', karlı' : ', yağmurlu' : ', yağışsız'}, grip yoğunluğu {w.flu > .66 ? 'yüksek' : w.flu > .33 ? 'orta' : 'düşük'}{w.holiday ? ', resmî tatil' : ''}. Hava durumu da simülasyondan gelir.</p></section>
      <section className="card"><h2>Model ne kadar yanılıyor</h2>{m && <table><thead><tr><th>Süre</th><th className="r">Model hatası</th><th className="r">“Aynı kalır” deseydik</th></tr></thead><tbody>{m.metrics.map(x => <tr key={x.h}><td>{H[x.h]}</td><td className="r"><b>{x.mae.toLocaleString('tr-TR')} puan</b></td><td className="r">{x.naive.toLocaleString('tr-TR')} puan</td></tr>)}</tbody></table>}<p className="muted">Ortalama mutlak hata, modelin eğitimde görmediği {m?.test_rows.toLocaleString('tr-TR')} sentetik kayıt üzerinde ölçüldü. Grafikteki bant, tahminlerin yaklaşık %80’inin düştüğü aralıktır. Gerçek hastanede başarı için kurum verisiyle yeniden eğitim gerekir.</p></section>
    </div>
  </>
}
