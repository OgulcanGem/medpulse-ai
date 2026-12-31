import { useEffect, useState } from 'react'
import { near } from './config'
import { hours, useStore } from './store'
import type { HospSnap, HourRow } from './sim/types'

/** "genel" ya da bölüm anahtarı için değer. Kapalı ya da olmayan bölümde null. */
export const at = (r: HourRow, k: string) => (k === 'genel' ? r.occ : r.depts[k] ?? null)
export const hourOf = (t: number) => new Date(t).getHours()
export const PARTS: [string, number, number][] = [['Sabah', 6, 12], ['Öğleden sonra', 12, 18], ['Akşam', 18, 24], ['Gece', 0, 6]]
export const partOf = (t: number) => PARTS.find(p => hourOf(t) >= p[1] && hourOf(t) < p[2])![0]
/** Acil serviste ilk üç saatte simülasyon sonucu XGBoost tahminiyle birleştirilir; ilk satır ölçülen değerdir. */
export function blend(rows: HourRow[], h: HospSnap | undefined): HourRow[] {
  if (!h || !rows.length) return rows
  const P = [{ h: 0, v: h.edOcc }, ...h.forecast], t0 = rows[0].t
  return rows.map((r, i) => {
    if (!i) return { ...r, occ: h.occ, depts: Object.fromEntries(Object.entries(r.depts).map(([k, v]) => [k, h.depts[k]?.open ? h.depts[k].occ : v === null ? null : h.depts[k]?.occ ?? v])) }
    const m = (r.t - t0) / 6e4, j = P.findIndex(p => p.h >= m); if (j < 1) return r
    const a = P[j - 1], b = P[j], x = a.v + (b.v - a.v) * (m - a.h) / (b.h - a.h)
    return { ...r, depts: { ...r.depts, acil: x * .6 + (r.depts.acil ?? x) * .4 } }
  })
}
/** Seçili hastanenin ve yakınındakilerin sonraki 24 saati. Sonuçlar geldikçe dolar, saat ilerledikçe yenilenir. */
export function useHours(first: string) {
  const snap = useStore(s => s.snap)!, slot = Math.floor(snap.t / (10 * 6e4)), ids = near(first).map(h => h.id).join(), [all, setAll] = useState<Record<string, HourRow[]>>({}), [bad, setBad] = useState(false)
  useEffect(() => {
    let dead = false
    ;(async () => { let err = false; for (const id of [first, ...ids.split(',').filter(x => x !== first)]) { try { const r = await hours(id); if (dead) return; setAll(o => ({ ...o, [id]: r })) } catch { err = true } } if (!dead) setBad(err) })()
    return () => { dead = true }
  }, [slot, ids, first])
  return { all: Object.fromEntries(Object.entries(all).filter(([k]) => snap.hospitals[k]).map(([k, r]) => [k, blend(r, snap.hospitals[k])])) as Record<string, HourRow[]>, bad }
}
