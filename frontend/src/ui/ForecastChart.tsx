import { useMemo } from 'react'
import Chart, { axis, tip } from './Chart'
import { clock } from '../level'
import type { HospSnap } from '../sim/types'
export default function ForecastChart({ h, t, height = 320 }: { h: HospSnap; t: number; height?: number }) {
  const option = useMemo(() => {
    const t0 = h.history.at(-1)?.t ?? 0, now = t
    const past = h.history.map(p => [now + (p.t - t0) * 6e4, +(p.v * 100).toFixed(1)]); past.push([now, +(h.edOcc * 100).toFixed(1)])
    const fut = [[now, h.edOcc * 100, 0], ...h.forecast.map(f => [now + f.h * 6e4, f.v * 100, f.e * 100])]
    const top = Math.ceil(Math.max(120, ...past.map(p => p[1]), ...fut.map(f => f[1] + f[2])) / 20) * 20
    return {
      grid: { left: 46, right: 18, top: 34, bottom: 30 }, legend: { top: 0, left: 0, itemWidth: 18, itemHeight: 3, icon: 'rect', textStyle: { color: '#47635f', fontSize: 13 }, data: ['Ölçülen', 'Tahmin', 'Tahmin aralığı'] },
      tooltip: { ...tip, trigger: 'axis', formatter: (ps: { seriesName: string; value: number[] }[]) => { const p = ps.find(x => x.seriesName === 'Tahmin') ?? ps.find(x => x.seriesName === 'Ölçülen'); return p ? `${clock(p.value[0])}<br><b>%${Math.round(p.value[1])}</b> ${p.seriesName.toLowerCase()}` : '' } },
      xAxis: { type: 'time', ...axis, splitLine: { show: false }, axisLabel: { ...axis.axisLabel, formatter: (v: number) => clock(v), hideOverlap: true } },
      yAxis: { type: 'value', min: 0, max: top, interval: 20, ...axis, axisLine: { show: false }, axisLabel: { ...axis.axisLabel, formatter: (v: number) => '%' + v } },
      series: [
        { id: 'alt', name: 'alt', type: 'line', stack: 'b', data: fut.map(f => [f[0], Math.max(0, f[1] - f[2])]), lineStyle: { opacity: 0 }, showSymbol: false, silent: true, tooltip: { show: false } },
        { id: 'bant', name: 'Tahmin aralığı', type: 'line', stack: 'b', data: fut.map(f => [f[0], 2 * f[2]]), lineStyle: { opacity: 0 }, itemStyle: { color: '#bfe6dc' }, areaStyle: { color: '#bfe6dc', opacity: .7 }, showSymbol: false, silent: true },
        { id: 'olcum', name: 'Ölçülen', type: 'line', data: past, showSymbol: false, lineStyle: { width: 2.5, color: '#0c4f4a' }, itemStyle: { color: '#0c4f4a' }, markLine: { silent: true, symbol: 'none', label: { formatter: 'Kapasite', position: 'insideStartTop', color: '#a51d28', fontSize: 13 }, lineStyle: { color: '#d8303c', type: 'solid', width: 1.2 }, data: [{ yAxis: 100 }] } },
        { id: 'tahmin', name: 'Tahmin', type: 'line', data: fut.map(f => [f[0], f[1]]), symbol: 'circle', symbolSize: 9, lineStyle: { width: 2.5, type: [6, 5], color: '#12938a' }, itemStyle: { color: '#12938a', borderColor: '#fff', borderWidth: 2 } },
      ],
    }
  }, [h, t])
  return <Chart option={option} height={height} label="Acil servis doluluğu, son üç saat ve sonraki üç saatin tahmini" />
}
