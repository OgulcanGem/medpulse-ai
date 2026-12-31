import type { HospCfg, PlanId } from '../config'
export type Triage = 'green' | 'yellow' | 'red'
export interface Room { name: string; floor: number; room: [number, number, number, number]; service: number; always: boolean }
export interface DeptSnap {
  waiting: number; inService: number; servers: number; staff: number; occ: number; waitOcc: number
  avgWait: number; perHour: number; in15: number; cap15: number; occ60: number; open: boolean
}
export interface EdSnap { active: number; triage: number; green: number; yellow: number; red: number; beds: number; bedsTotal: number; doctors: number; nurses: number; in1h: number; out1h: number }
export interface Flow { from: string; to: string; n: number }
export interface Alert { id: string; level: 'info' | 'warn' | 'critical'; title: string; text: string; dept?: string; at: number }
export interface HospSnap {
  id: string; active: number; capacity: number; occ: number; edOcc: number
  depts: Record<string, DeptSnap>; ed: EdSnap; flows: Flow[]; exits1h: number; transit: Flow[]
  forecast: { h: number; v: number; e: number }[]; history: { t: number; v: number; g: number }[]; alerts: Alert[]
}
export interface Snapshot { t: number; speed: number; paused: boolean; weather: { temp: number; rain: boolean; flu: number; holiday: boolean; dow: number }; hospitals: Record<string, HospSnap>; log: { t: number; hosp: string; text: string }[]; custom: HospCfg[] }
/** Yönetimin doldurduğu hastane formu; ayrıntılı yapı sim/hospital.ts içinde bundan üretilir. */
export interface HospForm { id: string; name: string; city: string; district: string; plan: PlanId; lat: number; lon: number; capacity: number; occ: number; depts: string[] }
/** Sonraki 24 saat: i saat sonraki tahmini doluluk (0-1). Kapalı bölümde değer yoktur. */
export interface HourRow { t: number; occ: number; depts: Record<string, number | null> }
export type Command =
  | { type: 'hospital'; form: HospForm }
  | { type: 'removeHospital'; id: string }
  | { type: 'add'; hosp: string; n: number }
  | { type: 'scenario'; hosp: string; kind: 'kaza' | 'grip' | 'mr' | 'kan' }
  | { type: 'staff'; hosp: string; dept: string; delta: number }
  | { type: 'speed'; value: number }
  | { type: 'pause'; value: boolean }
  | { type: 'reset' }
export interface WhatIfReq { hosp: string; dept: string; changes: Record<string, number>; minutes: number }
export interface WhatIfCol { wait: number; perHour: number; occ: number; waiting: number }
export interface WhatIfRes { now: WhatIfCol; base: WhatIfCol; sim: WhatIfCol; series: { t: number; base: number; sim: number }[]; others: { dept: string; base: number; sim: number }[]; runs: number }
