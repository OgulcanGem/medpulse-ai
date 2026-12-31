import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { LineChart, SankeyChart, BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, MarkLineComponent, LegendComponent, AriaComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
echarts.use([LineChart, SankeyChart, BarChart, GridComponent, TooltipComponent, MarkLineComponent, LegendComponent, AriaComponent, CanvasRenderer])
export const FONT = "'Wix Madefor Text Variable', system-ui, sans-serif"
export const axis = { axisLine: { lineStyle: { color: '#c3d5d1' } }, axisTick: { show: false }, axisLabel: { color: '#47635f', fontFamily: FONT, fontSize: 13 }, splitLine: { lineStyle: { color: '#e6efed' } } }
export const tip = { backgroundColor: '#fff', borderColor: '#c3d5d1', textStyle: { color: '#0c2e2c', fontFamily: FONT, fontSize: 14 }, extraCssText: 'box-shadow:0 6px 20px #0c2e2c22;border-radius:8px' }
export default function Chart({ option, height, label }: { option: echarts.EChartsCoreOption; height: number; label: string }) {
  const el = useRef<HTMLDivElement>(null), ch = useRef<echarts.ECharts>(null)
  useEffect(() => { const c = ch.current = echarts.init(el.current!); const ro = new ResizeObserver(() => c.resize()); ro.observe(el.current!); return () => { ro.disconnect(); c.dispose() } }, [])
  useEffect(() => { ch.current?.setOption({ textStyle: { fontFamily: FONT }, animationDuration: 500, animationDurationUpdate: 700, ...option }) }, [option])
  return <div ref={el} style={{ height }} role="img" aria-label={label} />
}
