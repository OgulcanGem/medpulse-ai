import { useSyncExternalStore } from 'react'
import { Engine } from './sim/engine'
import { setModel, type Model } from './sim/forecast'
import type { Command, Snapshot, WhatIfReq, WhatIfRes } from './sim/types'

export type Role = 'vatandas' | 'yonetim'
interface State { snap: Snapshot | null; role: Role; hosp: string; mode: 'demo' | 'sunucu'; model: Model | null; askLogin: boolean; dept: string | null }
let st: State = { snap: null, role: 'vatandas', hosp: 'firat', mode: 'demo', model: null, askLogin: false, dept: null }
const subs = new Set<() => void>()
const set = (p: Partial<State>) => { st = { ...st, ...p }; subs.forEach(f => f()) }
export const useStore = <T,>(f: (s: State) => T) => useSyncExternalStore(cb => { subs.add(cb); return () => { subs.delete(cb) } }, () => f(st))
export const getState = () => st
export const setHosp = (hosp: string) => set({ hosp, dept: null })
export const setDept = (dept: string | null) => set({ dept })
export const closeLogin = () => set({ askLogin: false })

/** Vatandaş görünümünden personel, yatak, hareketlilik ve operasyon verisini çıkarır. Sunucu kipinde bunu backend yapar. */
function redact(s: Snapshot): Snapshot {
  return { ...s, log: [], hospitals: Object.fromEntries(Object.entries(s.hospitals).map(([k, h]) => [k, { ...h, flows: [], transit: [], exits1h: 0, alerts: [], ed: { ...h.ed, beds: 0, bedsTotal: 0, doctors: 0, nurses: 0, in1h: 0, out1h: 0 }, depts: Object.fromEntries(Object.entries(h.depts).map(([q, d]) => [q, { ...d, servers: 0, staff: 0, in15: 0, cap15: 0 }])) }])) }
}
let eng: Engine | null = null, ws: WebSocket | null = null, token = '', last = performance.now()
const publish = () => { if (eng) { const s = eng.snapshot(); set({ snap: st.role === 'yonetim' ? s : redact(s) }) } }
function tick() { const now = performance.now(), dt = Math.min(5, (now - last) / 1000); last = now; if (eng && !eng.paused) { eng.advance(dt * eng.speed / 60); publish() } }
function connect() {
  ws?.close(); const w = new WebSocket(new URL('ws', location.href).href.replace(/^http/, 'ws').replace(/#.*/, '')); ws = w
  w.onopen = () => w.send(JSON.stringify(token ? { token } : {}))
  w.onmessage = e => set({ snap: JSON.parse(e.data) })
  w.onclose = () => { if (ws === w) setTimeout(connect, 2000) }
}
export async function boot() {
  const j = (u: string, ms: number) => fetch(u, { signal: AbortSignal.timeout(ms) }).then(r => (r.ok ? r.json() : null)).catch(() => null)
  const [h, m] = await Promise.all([j('api/health', 1500), j('model.json', 20000)])
  if (m) { setModel(m); set({ model: m }) }
  if (h?.app === 'medpulse') { set({ mode: 'sunucu' }); connect(); return }
  eng = new Engine(); publish(); last = performance.now(); setInterval(tick, 1000)
}
export async function setRole(role: Role) {
  if (st.mode === 'sunucu') { if (role === 'yonetim' && !token) return set({ askLogin: true }); set({ role }); if (role === 'vatandas') token = ''; connect(); return }
  set({ role }); publish()
}
export async function login(password: string) {
  const r = await fetch('api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }) })
  if (!r.ok) return false
  token = (await r.json()).token; set({ askLogin: false, role: 'yonetim' }); connect(); return true
}
export function send(c: Command) {
  if (st.role !== 'yonetim') return
  if (eng) { if (c.type === 'reset') eng = new Engine(); else eng.command(c); publish() } else ws?.send(JSON.stringify(c))
}
export async function whatIf(q: WhatIfReq): Promise<WhatIfRes> {
  if (eng) return eng.whatIf(q)
  const r = await fetch('api/whatif', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(q) })
  if (!r.ok) throw new Error('Simülasyon çalıştırılamadı'); return r.json()
}
