import { useSyncExternalStore } from 'react'
import { Engine } from './sim/engine'
import { setModel, type Model } from './sim/forecast'
import { CFG, setCustom, type HospCfg } from './config'
import type { Command, HourRow, Snapshot, WhatIfReq, WhatIfRes } from './sim/types'

export type Role = 'vatandas' | 'yonetim'
interface State { snap: Snapshot | null; role: Role; hosp: string; mode: 'demo' | 'sunucu'; offline: boolean; model: Model | null; askLogin: boolean; dept: string | null; ai: boolean }
let st: State = { snap: null, role: 'vatandas', hosp: 'bilkent', mode: 'demo', offline: false, model: null, askLogin: false, dept: null, ai: false }
const subs = new Set<() => void>()
const KEY = 'medpulse-hastaneler'
const load = (): HospCfg[] => { try { const l = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(l) ? l.filter(h => h?.id && h.custom && h.city && CFG.plans[h.plan as 'ilce'] && h.depts?.acil && h.ed) : [] } catch { return [] } }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(CFG.hospitals.filter(h => h.custom))) } catch { /* depolama kapalı: ekleme bu oturumda geçerli kalır */ } }
/** Seçili hastane silindiyse ilk hastaneye döner. */
const onSnap = (s: Snapshot) => { set({ snap: s, offline: false, ...(s.hospitals[st.hosp] ? {} : { hosp: CFG.hospitals[0].id, dept: null }) }) }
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
const publish = () => { if (eng) { const s = eng.snapshot(); onSnap(st.role === 'yonetim' ? s : redact(s)) } }
function tick() { const now = performance.now(), dt = Math.min(5, (now - last) / 1000); last = now; if (eng && !eng.paused) { eng.advance(dt * eng.speed / 60); publish() } }
/** public/sunucu.json: kip "otomatik" (sunucu varsa bağlan, yoksa örnek veri), "sunucu" (yalnızca sunucu) ya da "ornek" (yalnızca örnek veri). adres boşsa site ile aynı adres kullanılır. */
let base = location.href.replace(/[?#].*/, '')
const api = (p: string) => new URL(p, base).href
function connect() {
  ws?.close(); const w = new WebSocket(api('ws').replace(/^http/, 'ws')); ws = w
  w.onopen = () => w.send(JSON.stringify(token ? { token } : {}))
  w.onmessage = e => { const s = JSON.parse(e.data) as Snapshot; setCustom(s.custom ?? []); onSnap(s) }
  w.onclose = e => { if (ws === w) { if (e.code === 4401) { token = ''; set({ role: 'vatandas', askLogin: true }); return connect() } set({ offline: true }); setTimeout(() => { if (ws === w) connect() }, 2000) } }
}
export async function boot() {
  const j = (u: string, ms: number) => fetch(u, { signal: AbortSignal.timeout(ms) }).then(r => (r.ok ? r.json() : null)).catch(() => null)
  const cfg: { kip?: string; adres?: string } = (await j('sunucu.json', 5000)) ?? {}
  if (cfg.adres) base = new URL(cfg.adres.replace(/\/*$/, '/'), location.href).href
  const [h, m] = await Promise.all([cfg.kip === 'ornek' ? null : j(api('api/health'), 4000), j('model.json', 20000)])
  if (m) { setModel(m); set({ model: m }) }
  if (h?.app === 'medpulse' || cfg.kip === 'sunucu') { set({ mode: 'sunucu', ai: !!h?.ai }); connect(); return }
  setCustom(load()); eng = new Engine(); publish(); last = performance.now(); setInterval(tick, 1000)
}
export async function setRole(role: Role) {
  if (st.mode === 'sunucu') { if (role === 'yonetim' && !token) return set({ askLogin: true }); set({ role }); if (role === 'vatandas') token = ''; connect(); return }
  set({ role }); publish()
}
export async function login(password: string) {
  const r = await fetch(api('api/login'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }) })
  if (!r.ok) return false
  token = (await r.json()).token; set({ askLogin: false, role: 'yonetim' }); connect(); return true
}
export function send(c: Command) {
  if (st.role !== 'yonetim') return
  if (eng) { if (c.type === 'reset') eng = new Engine(); else eng.command(c); if (c.type === 'hospital' || c.type === 'removeHospital') keep(); publish() } else ws?.send(JSON.stringify(c))
}
export async function whatIf(q: WhatIfReq): Promise<WhatIfRes> {
  if (eng) return eng.whatIf(q)
  const r = await fetch(api('api/whatif'), { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(q) })
  if (!r.ok) throw new Error('Simülasyon çalıştırılamadı'); return r.json()
}

/** Sunucuda yapay zekâ anahtarı varsa soruyu oraya iletir; yanıt alınamazsa null döner ve yerel asistan devreye girer. */
export async function askServer(messages: { role: 'user' | 'assistant'; content: string }[]): Promise<string | null> {
  while (messages.length && messages[0].role !== 'user') messages.shift()
  try { const r = await fetch(api('api/asistan'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages, hosp: st.hosp }), signal: AbortSignal.timeout(60000) }); return r.ok ? (await r.json()).text : null } catch { return null }
}
const cache = new Map<string, { t: number; rows: Promise<HourRow[]> }>()
/** Seçilen hastanenin sonraki 24 saati. 20 simülasyon dakikası geçerli sayılır. */
export function hours(id: string): Promise<HourRow[]> {
  const t = st.snap?.t ?? 0, c = cache.get(id); if (c && t >= c.t && t - c.t < 20 * 6e4 && new Date(t).getHours() === new Date(c.t).getHours()) return c.rows
  const rows = eng ? new Promise<HourRow[]>((ok, no) => setTimeout(() => { try { ok(eng!.hours(id)) } catch (e) { no(e) } }, 30)) : fetch(api('api/hours/' + encodeURIComponent(id))).then(r => { if (!r.ok) throw new Error('Saatlik tahmin alınamadı'); return r.json() })
  cache.set(id, { t, rows }); rows.catch(() => cache.delete(id)); return rows
}
