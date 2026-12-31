import type { ReactNode } from 'react'
import { CFG, cityList } from '../config'
import { level, pct } from '../level'
import { setHosp, useStore } from '../store'
export const Dot = ({ v }: { v: number }) => <i className="dot" style={{ background: level(v).color }} aria-hidden />
export const Meter = ({ v, label }: { v: number; label?: string }) => <span className="meter" role="img" aria-label={`${label ?? 'Doluluk'} ${pct(v)}, ${level(v).name}`}><i style={{ width: `${Math.min(100, v * 100)}%`, background: level(v).color }} /></span>
export const Occ = ({ v }: { v: number }) => <span className="occ"><Dot v={v} /><b>{pct(v)}</b><small>{level(v).name}</small></span>
export function Picker() {
  const hosp = useStore(s => s.hosp)
  return <label className="picker"><span className="sr">Hastane</span><select id="hastane" value={hosp} onChange={e => setHosp(e.target.value)}>{cityList().map(c => <optgroup key={c} label={c}>{CFG.hospitals.filter(h => h.city === c).map(h => <option key={h.id} value={h.id}>{h.name}</option>)}</optgroup>)}</select></label>
}
export const Stage = ({ title, text, children }: { title: string; text: string; children?: ReactNode }) => <header className="stage"><div><h1>{title}</h1><p>{text}</p><Picker /></div>{children}</header>
export const Stat = ({ v, k, sub }: { v: ReactNode; k: string; sub?: ReactNode }) => <div className="stat"><b>{v}</b><span>{k}</span>{sub && <small>{sub}</small>}</div>
