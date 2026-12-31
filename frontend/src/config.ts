import raw from '../../shared/config.json'
import type { Room } from './sim/types'
export interface HospCfg {
  id: string; name: string; short: string; district: string; type: string; lat: number; lon: number; active: number; occ: number
  depts: Record<string, { waiting: number; inService: number; occ: number }>
  ed: { doctors: number; nurses: number; triage: number; green: number; yellow: number; red: number; beds: number; bedsTotal: number; in1h: number; out1h: number }
}
export const CFG = raw as unknown as {
  departments: Record<string, Room>; routing: Record<string, Record<string, number>>; floors: string[]; hospitals: HospCfg[]
  edProfile: number[]; opProfile: number[]; startHour: number; walkMinutes: [number, number]
  triage: { mix: Record<string, number>; service: Record<string, number>; triageMinutes: number }
  seedFlows: [string, string, number][]; seedExits: number
}
export const DEPTS = CFG.departments
export const HOSP = Object.fromEntries(CFG.hospitals.map(h => [h.id, h])) as Record<string, HospCfg>
export const dname = (k: string) => DEPTS[k]?.name ?? (k === 'cikis' ? 'Çıkış' : k === 'giris' ? 'Giriş' : k)
