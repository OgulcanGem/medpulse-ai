import { CFG, type HospCfg } from '../config'
import type { HospForm } from './types'
const TPL = { universite: 'firat', sehir: 'fethisekin', ilce: 'kovancilar' }
const ORDER = ['firat', 'fethisekin', 'karakocan', 'palu', 'kovancilar']
const clip = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
/** Formdan hastane kurar: aynı tipteki örnek hastaneyi kapasiteye ve doluluğa göre ölçekler. backend/app/hospital.py ile aynıdır. */
export function buildHospital(f: HospForm): HospCfg {
  const base = CFG.hospitals.filter(h => !h.custom), tpl = base.find(h => h.id === TPL[f.plan])!, cap = clip(Math.round(f.capacity), 40, 3000), occ = clip(f.occ, .1, 1.1)
  const k = cap / (tpl.active / tpl.occ), r = occ / tpl.occ, depts: HospCfg['depts'] = {}
  for (const d of new Set(['acil', ...f.depts])) {
    if (!CFG.plans[f.plan].rooms[d]) continue
    const src = tpl.depts[d] ? tpl : ORDER.map(i => base.find(h => h.id === i)!).find(h => h.depts[d])!, kk = src === tpl ? k : cap / (src.active / src.occ), v = src.depts[d], bed = d === 'servis' || d === 'ybu'
    const inService = Math.max(d === 'acil' ? 2 : 1, Math.round(v.inService * kk * (bed ? r : 1))), waiting = bed ? 0 : Math.max(d === 'acil' ? 2 : 0, Math.round(v.waiting * kk * r))
    depts[d] = { waiting, inService, occ: clip(v.occ * r, .08, 1.15) }
  }
  const a = depts.acil, n = a.waiting + a.inService, triage = Math.min(a.waiting, Math.round(n * .1)), red = Math.min(a.inService, Math.round(n * .05)), yellow = Math.round(n * .28), e = tpl.ed, up = (x: number, m: number) => Math.max(m, Math.round(x * k))
  const ed = { doctors: up(e.doctors, 1), nurses: up(e.nurses, 2), triage, red, yellow, green: n - triage - red - yellow, beds: 0, bedsTotal: up(e.bedsTotal, 2), in1h: up(e.in1h * r, 2), out1h: up(e.out1h * r, 2) }
  ed.beds = Math.min(ed.bedsTotal, Math.round((yellow + red) * .7))
  return { id: f.id, name: f.name, short: f.name.replace(/\s+(Devlet |Şehir |Üniversite(si)? |Eğitim ve Araştırma )?Hastanesi$/i, '') || f.name, city: f.city, district: f.district, type: CFG.plans[f.plan].name, lat: f.lat, lon: f.lon, plan: f.plan, custom: true, active: Object.values(depts).reduce((s, d) => s + d.waiting + d.inService, 0), occ, depts, ed }
}
export const newId = (name: string) => { const b = name.toLocaleLowerCase('tr').replace(/[çğıöşü]/g, c => 'cgiosu'['çğıöşü'.indexOf(c)]).replace(/[^a-z0-9]+/g, '-').slice(0, 24).replace(/^-|-$/g, '') || 'hastane'; let i = b, n = 2; while (CFG.hospitals.some(h => h.id === i)) i = `${b}-${n++}`; return i }
