import raw from '../../shared/config.json'
import type { Room } from './sim/types'
export type PlanId = 'universite' | 'sehir' | 'ilce'
/** 3D kat modeli: blender/hospital_twin.py aynı yerleşimden üretir. hub: asansör, entry: giriş (x, y). */
export interface Plan { name: string; glb: string; building: string | null; half: number; ext: number; cols: number; floors: string[]; hub: [number, number]; entry: [number, number]; rooms: Record<string, { floor: number; room: [number, number, number, number] }> }
export interface HospCfg {
  id: string; name: string; short: string; city: string; district: string; type: string; lat: number; lon: number; plan: PlanId; custom?: boolean; active: number; occ: number
  depts: Record<string, { waiting: number; inService: number; occ: number }>
  ed: { doctors: number; nurses: number; triage: number; green: number; yellow: number; red: number; beds: number; bedsTotal: number; in1h: number; out1h: number }
}
export const CFG = raw as unknown as {
  departments: Record<string, Room>; routing: Record<string, Record<string, number>>; floors: string[]; plans: Record<PlanId, Plan>; hospitals: HospCfg[]
  cities: Record<string, [number, number]>; edProfile: number[]; opProfile: number[]; startHour: number; walkMinutes: [number, number]
  triage: { mix: Record<string, number>; service: Record<string, number>; triageMinutes: number }
  seedFlows: [string, string, number][]; seedExits: number
}
/** Sonradan eklenen hastaneleri listeye işler; hazır beş hastaneye dokunmaz. */
export function setCustom(list: HospCfg[]) {
  for (const h of CFG.hospitals) if (h.custom) delete HOSP[h.id]
  CFG.hospitals = [...CFG.hospitals.filter(h => !h.custom), ...list]; for (const h of list) HOSP[h.id] = h
}
export const planOf = (id: string): Plan => CFG.plans[HOSP[id]?.plan ?? 'ilce']
export const DEPTS = CFG.departments
export const HOSP = Object.fromEntries(CFG.hospitals.map(h => [h.id, h])) as Record<string, HospCfg>
export const dname = (k: string) => DEPTS[k]?.name ?? (k === 'cikis' ? 'Çıkış' : k === 'giris' ? 'Giriş' : k)
/** Şehirler, hastane listesindeki sırayla. */
export const cityList = () => [...new Set(CFG.hospitals.map(h => h.city))]
export const km = (a: HospCfg, b: HospCfg) => Math.hypot((a.lat - b.lat) * 111, (a.lon - b.lon) * 111 * Math.cos(a.lat * Math.PI / 180))
/** Hastanenin kendisi ve karşılaştırılabilecek en yakınları: önce aynı şehir, en az n hastane olana kadar yakındakiler. */
export function near(id: string, n = 5): HospCfg[] {
  const me = HOSP[id], l = [...CFG.hospitals].sort((a, b) => km(me, a) - km(me, b)), same = l.filter(h => h.city === me.city)
  return same.length >= n ? same : [...same, ...l.filter(h => h.city !== me.city).slice(0, n - same.length)]
}
