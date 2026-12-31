import { CFG, DEPTS, HOSP, dname, setCustom, type HospCfg } from '../config'
import { buildHospital } from './hospital'
import { predict } from './forecast'
import type { Alert, Command, DeptSnap, Flow, HospSnap, HourRow, Snapshot, Triage, WhatIfCol, WhatIfReq, WhatIfRes } from './types'

/** Hasta bazlı, olay güdümlü hastane simülasyonu. Süre birimi: dakika. backend/app/engine.py ile aynı kuralları izler. */
interface P { t: number; done: number; tri: Triage | null; seen: number }
interface Dept { waiting: P[]; busy: P[]; servers: number; perStaff: number; cap: number; ext: number; service: number; slow: number; slowUntil: number }
interface Hosp {
  id: string; depts: Record<string, Dept>; transit: { from: string; to: string; at: number; tri?: Triage }[]; flows: { t: number; from: string; to: string }[]
  capacity: number; edIn: number[]; edOut: number[]; hist: { t: number; v: number; g: number }[]; boost: { until: number; f: Record<string, number> } | null; doctors: number; nurses: number; beds: number; extraIn: number
}
const BED = new Set(['servis', 'ybu'])
const TRI: Triage[] = ['red', 'yellow', 'green']
const clip = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const prof = (p: number[], h: number) => { const i = Math.floor(h) % 24, f = h % 1; return p[i] * (1 - f) + p[(i + 1) % 24] * f }

export class Engine {
  t: number; hs: Record<string, Hosp> = {}; speed = 20; paused = false; log: Snapshot['log'] = []; seed: number
  weather: Snapshot['weather']; day0: number; nextEvent: number; lastHist: number
  constructor(seed = Date.now() % 1e9) {
    this.seed = seed | 0
    const d = new Date(); while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1)
    d.setHours(0, 0, 0, 0); this.day0 = d.getTime(); this.t = CFG.startHour * 60; this.lastHist = this.t; this.nextEvent = this.t + 75
    const doy = (d.getTime() - new Date(d.getFullYear(), 0, 1).getTime()) / 864e5, s = Math.cos(2 * Math.PI * (doy - 20) / 365)
    const fixed = ['1-1', '4-23', '5-1', '5-19', '7-15', '8-30', '10-29']
    this.weather = { temp: Math.round(12 - 13 * s), rain: s > .4, flu: clip(.5 + .45 * s, 0, 1), holiday: fixed.includes(`${d.getMonth() + 1}-${d.getDate()}`), dow: (d.getDay() + 6) % 7 }
    for (const h of CFG.hospitals) this.hs[h.id] = this.init(h)
  }
  rnd() { let t = (this.seed = (this.seed + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  exp(m: number) { return -Math.log(1 - this.rnd()) * m }
  poisson(l: number) { if (l <= 0) return 0; const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= this.rnd() } while (p > L); return k - 1 }
  pickTri(): Triage { const r = this.rnd(), m = CFG.triage.mix; return r < m.red ? 'red' : r < m.red + m.yellow ? 'yellow' : 'green' }
  svc(k: string, d: Dept, p: P) { const m = k === 'acil' ? CFG.triage.service[p.tri ?? 'green'] * d.service / DEPTS.acil.service : d.service; return this.exp(m * (d.slowUntil > this.t ? d.slow : 1)) }

  init(h: HospCfg): Hosp {
    const depts: Record<string, Dept> = {}, thr: Record<string, number> = {}
    for (const [k, v] of Object.entries(h.depts)) {
      const cap = (v.waiting + v.inService) / v.occ, servers = BED.has(k) ? Math.round(cap) : v.inService
      const perStaff = k === 'acil' ? servers / h.ed.doctors : k === 'servis' ? 12 : k === 'ybu' ? 3 : 1
      depts[k] = { waiting: [], busy: [], servers, perStaff, cap, ext: 0, service: DEPTS[k].service, slow: 1, slowUntil: 0 }
      thr[k] = v.inService / DEPTS[k].service * 60
    }
    thr.acil = h.ed.in1h * .97
    for (const k in depts) {
      let inflow = 0
      for (const s in depts) inflow += thr[s] * (CFG.routing[s]?.[k] ?? 0)
      depts[k].ext = k === 'acil' ? h.ed.in1h : Math.max(0, thr[k] * .98 - inflow)
      const v = h.depts[k], d = depts[k]
      for (let i = 0; i < v.waiting; i++) d.waiting.push({ t: this.t - this.rnd() * 60, done: 0, tri: null, seen: 0 })
      for (let i = 0; i < v.inService; i++) d.busy.push({ t: this.t - 60, done: 0, tri: null, seen: this.t })
    }
    // acil: triyaj dağılımını başlangıç tablosuna eşitle
    const a = depts.acil, all: (Triage | null)[] = [...Array(h.ed.red).fill('red'), ...Array(h.ed.yellow).fill('yellow'), ...Array(h.ed.green).fill('green'), ...Array(h.ed.triage).fill(null)]
    const nb = a.busy.length, reds = all.slice(0, h.ed.red), ny = Math.min(h.ed.yellow, Math.round((nb - h.ed.red) * .64)), rest = all.slice(h.ed.red)
    const inS = [...reds, ...rest.splice(0, ny)]; while (inS.length < nb) inS.push(rest.splice(rest.lastIndexOf('green'), 1)[0])
    a.busy.forEach((p, i) => (p.tri = inS[i])); rest.sort((x, y) => (x === null ? 1 : 0) - (y === null ? 1 : 0)).forEach((x, i) => { a.waiting[i].tri = x; a.waiting[i].seen = x ? 0 : this.t + this.rnd() * 7; if (!x) a.waiting[i].t = this.t })
    for (const k in depts) for (const p of depts[k].busy) p.done = this.t + this.svc(k, depts[k], p)
    const past = (n: number) => Array.from({ length: n }, () => this.t - this.rnd() * 59).sort((x, y) => x - y)
    const scale = h.active / 1240, flows: Hosp['flows'] = []
    for (const s in depts) for (const [to, p] of Object.entries(CFG.routing[s] ?? {})) if (depts[to]) {
      const fix = h.id === 'firat' ? CFG.seedFlows.find(f => f[0] === s && f[1] === to)?.[2] : undefined
      for (const t of past(fix ?? Math.round(thr[s] * p))) flows.push({ t, from: s, to })
    }
    for (const t of past(Math.round(CFG.seedExits * scale))) flows.push({ t, from: ['eczane', 'acil', 'servis', 'goz'][Math.floor(this.rnd() * 4)] , to: 'cikis' })
    flows.sort((x, y) => x.t - y.t)
    const o0 = h.depts.acil.occ, now = this.t / 60, hist: Hosp['hist'] = []
    for (let m = 180; m >= 0; m -= 5) { const r = (prof(CFG.edProfile, now - m / 60 + 24) / prof(CFG.edProfile, now)) ** .45, w = m / 180; hist.push({ t: this.t - m, v: o0 * (r + (this.rnd() - .5) * .05 * w ** .3 * (m ? 1 : 0)), g: h.occ * (1 - w * .09 + (this.rnd() - .5) * .012 * (m ? 1 : 0)) }) }
    return { id: h.id, depts, transit: [], flows, capacity: h.active / h.occ, edIn: past(h.ed.in1h), edOut: past(h.ed.out1h), hist, boost: null, doctors: h.ed.doctors, nurses: h.ed.nurses, beds: h.ed.bedsTotal, extraIn: 0 }
  }
  hour() { return (this.t / 60) % 24 }
  people(d: Dept) { return d.waiting.length + d.busy.length }
  /** O an çalışan hizmet noktası sayısı (vardiya + yoğunlukta açılan hızlı bakı alanı). */
  active(k: string, d: Dept) {
    if (BED.has(k)) return d.servers
    const h = this.hour()
    if (k === 'acil') { const r = prof(CFG.edProfile, h) / prof(CFG.edProfile, CFG.startHour); return d.servers * clip(r ** .9, .75, 1.45) * (1 + clip((this.people(d) / d.cap - .85) * 1.5, 0, .7)) }
    if (DEPTS[k].always) return Math.max(1, d.servers * (h > 7.5 && h < 18 ? 1 : .6))
    return h > 7.9 && h < 21 ? d.servers : 0
  }
  extRate(h: Hosp, k: string, d: Dept) {
    const hr = this.hour(); let r = d.ext
    if (k === 'acil') { r *= prof(CFG.edProfile, hr) / prof(CFG.edProfile, CFG.startHour) }
    else if (!BED.has(k)) { r *= prof(CFG.opProfile, hr) / prof(CFG.opProfile, CFG.startHour); const o = this.people(d) / d.cap; if (o > 1) r *= .55 }
    return r * (h.boost && h.boost.until > this.t ? h.boost.f[k] ?? 1 : 1)
  }
  arrive(h: Hosp, k: string, tri?: Triage) {
    const d = h.depts[k]; if (!d) return
    d.waiting.push({ t: this.t, done: 0, tri: tri ?? null, seen: k === 'acil' && !tri ? this.t + 2 + this.exp(CFG.triage.triageMinutes - 2) : 0 })
    if (k === 'acil') h.edIn.push(this.t)
  }
  stepHosp(h: Hosp, dt: number) {
    const t = this.t
    if (h.transit.length) { const rest: Hosp['transit'] = []; for (const x of h.transit) x.at <= t ? this.arrive(h, x.to, x.tri) : rest.push(x); h.transit = rest }
    for (const k in h.depts) {
      const d = h.depts[k]
      for (let n = this.poisson(this.extRate(h, k, d) * dt / 60); n > 0; n--) this.arrive(h, k)
      let w = 0
      for (let i = 0; i < d.busy.length; i++) {
        const p = d.busy[i]; if (p.done > t) { d.busy[w++] = p; continue }
        let r = this.rnd(), to = 'cikis'
        for (const [q, pr] of Object.entries(CFG.routing[k] ?? {})) { if (r < pr) { to = h.depts[q] ? q : 'cikis'; break } r -= pr }
        const open = to === 'cikis' || this.active(to, h.depts[to]) > 0
        if (!open) to = 'cikis'
        h.flows.push({ t, from: k, to }); if (k === 'acil') h.edOut.push(t)
        if (to !== 'cikis') h.transit.push({ from: k, to, at: t + CFG.walkMinutes[0] + this.rnd() * (CFG.walkMinutes[1] - CFG.walkMinutes[0]) })
      }
      d.busy.length = w
      const n = this.active(k, d)
      if (k === 'acil') {
        for (const p of d.waiting) if (!p.tri && p.seen <= t) p.tri = this.pickTri()
        for (const tri of TRI) for (let i = 0; i < d.waiting.length; i++) {      // tıbbi öncelik: kırmızı hiçbir zaman beklemez
          if (d.busy.length >= n && tri !== 'red') break
          if (d.waiting[i].tri === tri) { const p = d.waiting.splice(i--, 1)[0]; p.done = t + this.svc(k, d, p); d.busy.push(p) }
        }
      } else while (d.waiting.length && d.busy.length < n) { const p = d.waiting.shift()!; p.done = t + this.svc(k, d, p); d.busy.push(p) }
    }
    const cut = t - 60; while (h.flows[0]?.t < cut) h.flows.shift(); while (h.edIn[0] < cut) h.edIn.shift(); while (h.edOut[0] < cut) h.edOut.shift()
  }
  advance(min: number, only?: string) {
    let left = min
    while (left > 1e-6) {
      const dt = Math.min(.5, left); left -= dt; this.t += dt
      for (const id in this.hs) if (!only || id === only) this.stepHosp(this.hs[id], dt)
      if (this.t - this.lastHist >= 5) { this.lastHist = this.t; for (const id in this.hs) { const h = this.hs[id]; h.hist.push({ t: this.t, v: this.occ(h.depts.acil), g: this.general(h) }); if (h.hist.length > 73) h.hist.shift() } }
      if (!only && this.t > this.nextEvent) { this.nextEvent = this.t + 60 + this.rnd() * 90; const ids = Object.keys(this.hs); this.scenario(ids[Math.floor(this.rnd() * ids.length)], (['kaza', 'grip', 'mr'] as const)[Math.floor(this.rnd() * 3)]) }
    }
  }
  occ(d: Dept) { return this.people(d) / d.cap }
  general(h: Hosp) { let n = h.transit.length; for (const k in h.depts) n += this.people(h.depts[k]); return n / h.capacity }
  note(hosp: string, text: string) { this.log.unshift({ t: this.t, hosp, text }); this.log.length = Math.min(this.log.length, 12) }
  send(h: Hosp, to: string, n: number, spread: number, tri?: () => Triage | undefined) { if (!h.depts[to]) to = 'acil'; for (let i = 0; i < n; i++) h.transit.push({ from: 'giris', to, at: this.t + .5 + this.rnd() * spread, tri: to === 'acil' ? tri?.() : undefined }) }
  scenario(id: string, kind: 'kaza' | 'grip' | 'mr' | 'kan') {
    const h = this.hs[id], small = HOSP[id].active < 500 ? .35 : 1
    if (kind === 'kaza') { const n = Math.round(24 * small); this.send(h, 'acil', n, 12, () => (this.rnd() < .25 ? 'red' : this.rnd() < .7 ? 'yellow' : 'green')); this.note(id, `Zincirleme trafik kazası: acile ${n} yaralı geliyor`) }
    if (kind === 'grip') { h.boost = { until: this.t + 120, f: { acil: 1.45, cocuk: 1.8, dahiliye: 1.6, kayit: 1.4 } }; this.note(id, 'Grip dalgası: 2 saat boyunca başvurular artıyor') }
    if (kind === 'mr' && h.depts.radyoloji) { h.depts.radyoloji.slow = 2.2; h.depts.radyoloji.slowUntil = this.t + 90; this.note(id, 'Radyolojide cihaz arızası: çekimler 90 dakika yavaşladı') }
    if (kind === 'kan' && h.depts.kan) {
      const d = h.depts.kan; d.service = 2.82; d.servers = 4; d.cap = 76 / .94; d.ext = 55; d.busy.length = Math.min(4, d.busy.length)
      while (d.busy.length < 4) d.busy.push({ t: this.t, done: this.t + this.exp(2.8), tri: null, seen: 0 })
      while (d.waiting.length < 72) d.waiting.push({ t: this.t - this.rnd() * 40, done: 0, tri: null, seen: 0 })
      this.note(id, 'Kan alma sabah yoğunluğu: 72 hasta sırada, 4 personel görevde')
    }
  }
  command(c: Command) {
    if (c.type === 'speed') this.speed = c.value
    else if (c.type === 'pause') this.paused = c.value
    else if (c.type === 'add') { const h = this.hs[c.hosp]; const n = c.n; this.send(h, 'acil', Math.round(n * .4), 10); this.send(h, 'kayit', Math.round(n * .3), 10); this.send(h, 'dahiliye', Math.round(n * .15), 10); this.send(h, 'cocuk', n - Math.round(n * .4) - Math.round(n * .3) - Math.round(n * .15), 10); this.note(c.hosp, `${n} yeni hasta hastaneye giriş yapıyor`) }
    else if (c.type === 'hospital') { const h = buildHospital(c.form); setCustom([...CFG.hospitals.filter(x => x.custom && x.id !== h.id), h]); this.hs[h.id] = this.init(h) }
    else if (c.type === 'removeHospital') { if (HOSP[c.id]?.custom) { setCustom(CFG.hospitals.filter(x => x.custom && x.id !== c.id)); delete this.hs[c.id]; this.log = this.log.filter(l => l.hosp !== c.id) } }
    else if (c.type === 'scenario') this.scenario(c.hosp, c.kind)
    else if (c.type === 'staff') { this.staff(this.hs[c.hosp], c.dept, c.delta); this.note(c.hosp, `${dname(c.dept)}: personel ${c.delta > 0 ? '+' : ''}${c.delta}`) }
  }
  staff(h: Hosp, k: string, delta: number) { const d = h.depts[k]; if (!d) return; d.servers = Math.max(1, d.servers + delta * d.perStaff); if (k === 'acil') h.doctors = Math.max(1, h.doctors + delta) }

  thr(k: string, d: Dept) { return Math.max(.01, Math.min(this.active(k, d), BED.has(k) ? Math.max(1, d.busy.length) : 1e9) / (d.service * (d.slowUntil > this.t ? d.slow : 1)) * 60) }
  inflow(h: Hosp, k: string, m: number) {
    let n = this.extRate(h, k, h.depts[k]) * m / 60
    for (const x of h.transit) if (x.to === k && x.at <= this.t + m) n++
    for (const s in h.depts) { const p = CFG.routing[s]?.[k]; if (p) n += p * Math.min(this.people(h.depts[s]), Math.min(h.depts[s].busy.length, this.active(s, h.depts[s])) * m / h.depts[s].service) }
    return n
  }
  dsnap(h: Hosp, k: string): DeptSnap {
    const d = h.depts[k], thr = this.thr(k, d), in15 = this.inflow(h, k, 15), in60 = this.inflow(h, k, 60), n = this.people(d), act = this.active(k, d)
    const bed = BED.has(k), wcap = Math.max(1, d.cap - d.servers), out60 = Math.min(n + in60, bed ? d.busy.length / d.service * 60 : thr)
    return { waiting: d.waiting.length, inService: d.busy.length, servers: Math.round(d.servers), staff: k === 'acil' ? h.doctors : Math.max(1, Math.round(d.servers / d.perStaff)), occ: n / d.cap, waitOcc: bed ? 0 : d.waiting.length / wcap, avgWait: d.waiting.length ? act ? d.waiting.length / thr * 60 : 0 : 0, perHour: thr, in15, cap15: thr / 4, occ60: Math.max(bed ? 0 : in60 * d.service / 60, n + in60 - out60) / d.cap, open: act > 0 }
  }
  features(h: Hosp) {
    const a = h.depts.acil, hr = this.hour(), w = 2 * Math.PI * hr / 24, H = h.hist, at = (m: number) => H[Math.max(0, H.length - 1 - Math.round(m / 5))].v
    const c = HOSP[h.id], hol = this.weather.holiday ? 1 : 0, base = c.ed.doctors
    return [this.occ(a), at(30), at(60), h.edIn.length / a.cap, h.edOut.length / a.cap, Math.sin(w), Math.cos(w), Math.sin(2 * w), Math.cos(2 * w), this.weather.dow, hol, this.weather.temp, this.weather.rain ? 1 : 0, this.weather.flu, h.doctors / base, c.ed.in1h * 4 * prof(CFG.opProfile, hr) * (this.weather.dow < 5 ? 1 : 0) / a.cap, a.service * (base / h.doctors) ** .5, c.ed.in1h < 20 ? 1 : 0]
  }
  hsnap(h: Hosp): HospSnap {
    const depts: Record<string, DeptSnap> = {}; for (const k in h.depts) depts[k] = this.dsnap(h, k)
    const a = h.depts.acil, all = [...a.waiting, ...a.busy], c = (x: Triage | null) => all.filter(p => p.tri === x).length, occ = this.occ(a)
    const inbound = h.transit.filter(x => x.to === 'acil').length / a.cap
    const forecast = predict(this.features(h)).map(f => ({ h: f.h, v: Math.max(.05, occ + f.d + inbound * Math.exp(-f.h / 180)), e: f.e }))
    const yr = c('yellow') + c('red'), count = (l: { from: string; to: string }[]) => { const m: Record<string, Flow> = {}; for (const x of l) (m[x.from + '>' + x.to] ??= { from: x.from, to: x.to, n: 0 }).n++; return Object.values(m).sort((x, y) => y.n - x.n) }
    let act = h.transit.length; for (const k in h.depts) act += this.people(h.depts[k])
    const s: HospSnap = {
      id: h.id, active: act, capacity: Math.round(h.capacity), occ: act / h.capacity, edOcc: occ, depts,
      ed: { active: all.length, triage: c(null), green: c('green'), yellow: c('yellow'), red: c('red'), beds: Math.min(h.beds, Math.round(yr * .7)), bedsTotal: h.beds, doctors: h.doctors, nurses: h.nurses, in1h: h.edIn.length, out1h: h.edOut.length },
      flows: count(h.flows.filter(f => f.to !== 'cikis')), exits1h: h.flows.filter(f => f.to === 'cikis').length, transit: count(h.transit), forecast, history: h.hist.slice(), alerts: [],
    }
    s.alerts = alerts(s, this.day0 + this.t * 6e4); return s
  }
  snapshot(): Snapshot { return { t: this.day0 + this.t * 6e4, speed: this.speed, paused: this.paused, weather: this.weather, hospitals: Object.fromEntries(Object.values(this.hs).map(h => [h.id, this.hsnap(h)])), log: this.log.map(l => ({ ...l, t: this.day0 + l.t * 6e4 })), custom: CFG.hospitals.filter(h => h.custom) } }

  fork(id: string, seed: number) { const e = Object.create(Engine.prototype) as Engine; Object.assign(e, { t: this.t, speed: 1, paused: false, log: [], seed, weather: this.weather, day0: this.day0, nextEvent: Infinity, lastHist: this.t, hs: { [id]: structuredClone(this.hs[id]) } }); return e }
  /** Hastanenin kopyasını 24 saat ileri çalıştırır, her tam saatte doluluğu kaydeder. */
  hours(id: string, runs = 5): HourRow[] {
    const rows: HourRow[] = Array.from({ length: 24 }, () => ({ t: 0, occ: 0, depts: {} }))
    for (let r = 0; r < runs; r++) {
      const e = this.fork(id, 500 + r * 91), first = 60 - (this.t % 60)
      for (let i = 0; i < 24; i++) {
        if (i) e.advance(i === 1 ? first : 40, id)
        const row = rows[i], n = i ? 3 : 1; row.t = this.day0 + e.t * 6e4      // tam saatin çevresindeki 20 dakikanın ortalaması
        for (let q = 0; q < n; q++) {
          if (q) e.advance(10, id)
          const h = e.hs[id]; row.occ += e.general(h) / runs / n
          for (const k in h.depts) row.depts[k] = q ? row.depts[k] === null ? null : row.depts[k] + e.occ(h.depts[k]) / runs / n : e.active(k, h.depts[k]) > 0 ? (row.depts[k] ?? 0) + e.occ(h.depts[k]) / runs / n : null
        }
      }
    }
    return rows
  }
  whatIf(q: WhatIfReq, runs = 16): WhatIfRes {
    const col = (e: Engine): WhatIfCol => { const h = e.hs[q.hosp], s = e.dsnap(h, q.dept); return { wait: s.avgWait, perHour: s.perHour, occ: s.occ, waiting: s.waiting } }
    const N = Math.round(q.minutes / 5), sum = [0, 1].map(() => Array(N + 1).fill(0) as number[]), acc = [0, 1].map(() => ({ wait: 0, perHour: 0, occ: 0, waiting: 0 })), oth = [0, 1].map(() => ({}) as Record<string, number>)
    for (let r = 0; r < runs; r++) for (const v of [0, 1]) {
      const e = this.fork(q.hosp, 1000 + r * 77); if (v) for (const [k, n] of Object.entries(q.changes)) e.staff(e.hs[q.hosp], k, n)
      sum[v][0] += e.hs[q.hosp].depts[q.dept].waiting.length
      for (let i = 1; i <= N; i++) { e.advance(5, q.hosp); sum[v][i] += e.hs[q.hosp].depts[q.dept].waiting.length }
      const c = col(e); for (const k in c) acc[v][k as keyof WhatIfCol] += c[k as keyof WhatIfCol] / runs
      for (const k in e.hs[q.hosp].depts) oth[v][k] = (oth[v][k] ?? 0) + e.occ(e.hs[q.hosp].depts[k]) / runs
    }
    return { now: col(this), base: acc[0], sim: acc[1], runs, series: sum[0].map((x, i) => ({ t: i * 5, base: x / runs, sim: sum[1][i] / runs })), others: Object.keys(oth[0]).filter(k => !BED.has(k)).map(k => ({ dept: k, base: oth[0][k], sim: oth[1][k] })) }
  }
}
export function alerts(s: HospSnap, t: number): Alert[] {
  const out: Alert[] = [], pct = (x: number) => '%' + Math.round(x * 100)
  if (s.edOcc >= 1) out.push({ id: 'ed-full', level: 'critical', title: 'Acil servis kapasite üzerinde', text: `Acil servis alan doluluğu ${pct(s.edOcc)}. Ek personel ve hizmet noktası ihtiyacını değerlendiriniz.`, dept: 'acil', at: t })
  else { let prev = { h: 0, v: s.edOcc }; for (const f of s.forecast) { if (f.v >= 1) { const m = Math.max(10, Math.round((prev.h + (f.h - prev.h) * (1 - prev.v) / (f.v - prev.v || 1)) / 10) * 10); out.push({ id: 'ed-risk', level: 'critical', title: 'Kapasite aşımı riski', text: `Önümüzdeki ${m} dakika içerisinde acil serviste kapasite aşımı riski öngörülüyor. Ek personel ve hizmet noktası ihtiyacını değerlendiriniz.`, dept: 'acil', at: t }); break } prev = f } }
  for (const [k, d] of Object.entries(s.depts)) {
    if (k === 'acil' || k === 'servis' || k === 'ybu' || !d.open) continue
    if (d.in15 > d.cap15 * 1.25 && d.in15 >= 6 && d.occ60 > .7) out.push({ id: 'in-' + k, level: 'warn', title: `${dname(k)} bölümüne akış artıyor`, text: `15 dakika içinde yaklaşık ${Math.round(d.in15)} hasta bekleniyor, bölüm bu sürede ${Math.round(d.cap15)} hastaya hizmet verebiliyor.`, dept: k, at: t })
    else if (d.occ >= .95) out.push({ id: 'occ-' + k, level: 'warn', title: `${dname(k)} doluluğu ${pct(d.occ)}`, text: `${d.waiting} kişi bekliyor, ortalama bekleme ${Math.round(d.avgWait)} dakika. Ek hizmet noktası açılması değerlendirilebilir.`, dept: k, at: t })
  }
  if (s.ed.beds >= s.ed.bedsTotal * .93) out.push({ id: 'beds', level: 'warn', title: 'Müşahede yatakları dolmak üzere', text: `${s.ed.bedsTotal} yatağın ${s.ed.beds} tanesi dolu.`, dept: 'acil', at: t })
  return out
}
