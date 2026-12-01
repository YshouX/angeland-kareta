'use client'

import { useState, type MouseEvent, type PointerEvent } from 'react'
import { number } from '@/lib/admin/analytics-values'

export type PlotSeries = { label: string; color: string; values: number[]; exact?: string[] }
type PlotProps = { labels: string[]; series: PlotSeries[]; unit: string; kind?: 'line' | 'columns' }
const chart = { left: 4, right: 416, top: 8, bottom: 148, width: 420, height: 158 }
const compact = new Intl.NumberFormat('en-PH', { notation: 'compact', maximumFractionDigits: 1 })

function upperBound(value: number) {
  if (value <= 4) return 4
  const magnitude = 10 ** Math.floor(Math.log10(value / 4))
  const step = Math.ceil(value / 4 / magnitude) * magnitude
  return step * 4
}

export function AnalyticsPlot({ labels, series, unit, kind = 'line' }: PlotProps) {
  const [selected, select] = useState<number | null>(null)
  if (!labels.length || !series.some(row => row.values.some(value => value > 0))) {
    return <p className="grid min-h-36 place-items-center py-4 text-center text-sm text-muted">No activity in the selected period.</p>
  }
  const width = chart.right - chart.left
  const height = chart.bottom - chart.top
  const bin = width / labels.length
  const sums = labels.map((_, index) => series.reduce((sum, item) => sum + (item.values[index] ?? 0), 0))
  const top = upperBound(kind === 'columns' ? Math.max(...sums) : Math.max(...series.flatMap(item => item.values)))
  const defaultIndex = sums.findLastIndex(value => value > 0)
  const active = Math.min(selected ?? defaultIndex, labels.length - 1)
  const x = (index: number) => kind === 'columns' || labels.length === 1
    ? chart.left + (index + .5) * bin : chart.left + index * width / (labels.length - 1)
  const y = (value: number) => chart.bottom - value / top * height
  const barWidth = Math.min(40, bin * .69)
  function explore(event: MouseEvent<SVGSVGElement> | PointerEvent<SVGSVGElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const fraction = ((event.clientX - bounds.left) / bounds.width * chart.width - chart.left) / width
    const index = kind === 'columns' ? Math.floor(fraction * labels.length) : Math.round(fraction * (labels.length - 1))
    select(Math.max(0, Math.min(labels.length - 1, index)))
  }
  const ticks = [...new Set([0, Math.floor((labels.length - 1) / 2), labels.length - 1])]
  return <div className="grid min-w-0 gap-2">
    <div className="grid min-w-0 grid-cols-[2.6rem_minmax(0,1fr)] rounded-field" tabIndex={0} role="group"
      aria-label={unit + ' chart. Use left and right arrow keys to explore periods.'}
      onKeyDown={event => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home' || event.key === 'End') {
          event.preventDefault()
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? labels.length - 1 : active + (event.key === 'ArrowLeft' ? -1 : 1)
          select(Math.max(0, Math.min(labels.length - 1, next)))
        }
      }}>
      <div className="relative h-36 text-[.6875rem] text-muted sm:h-48" aria-hidden>
        {[0, 1, 2, 3, 4].map(step => {
          const value = top * step / 4
          return <span key={step} className="absolute right-1.5 -translate-y-1/2" style={{ top: y(value) / chart.height * 100 + '%' }}>
            {compact.format(value)}
          </span>
        })}
      </div>
      <svg aria-hidden="true" viewBox={`0 0 ${chart.width} ${chart.height}`} preserveAspectRatio="none"
        className="block h-36 w-full cursor-crosshair text-muted sm:h-48" onClick={explore}
        onPointerMove={event => { if (event.pointerType === 'mouse') explore(event) }}>
        {[0, 1, 2, 3, 4].map(step => {
          const value = top * step / 4
          return <line key={step} x1={chart.left} x2={chart.right} y1={y(value)} y2={y(value)} stroke="var(--color-line)" />
        })}
        {kind === 'columns' ? labels.map((label, index) => {
          let base = 0
          return <g key={index}>{series.map(item => {
            const value = item.values[index] ?? 0
            const start = base
            base += value
            return value > 0 && <rect key={item.label} x={x(index) - barWidth / 2} width={barWidth} y={y(base)} height={y(start) - y(base)}
              fill={item.color}><title>{`${label} · ${item.label} · ${item.exact?.[index] ?? number(value)}`}</title></rect>
          })}</g>
        }) : series.map(item => <g key={item.label}>
          <polyline points={item.values.map((value, index) => `${x(index)},${y(value)}`).join(' ')} fill="none"
            stroke={item.color} strokeWidth={2.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {item.values.map((value, index) => <circle key={index} cx={x(index)} cy={y(value)} r={index === active ? 4 : 2}
            fill={item.color}><title>{`${labels[index]} · ${item.exact?.[index] ?? number(value)}`}</title></circle>)}
        </g>)}
        <line x1={x(active)} x2={x(active)} y1={chart.top} y2={chart.bottom} stroke="var(--color-forest)" strokeOpacity=".55" strokeDasharray="3 3" />
      </svg>
      <div className="col-start-2 flex justify-between gap-2 pr-1 text-[.6875rem] text-muted">
        {ticks.map(index => <span key={index} className="whitespace-nowrap">{labels[index]}</span>)}
      </div>
    </div>
    <div className="min-h-14 rounded-field border border-line bg-sage/35 px-3 py-2 text-xs" aria-live="polite">
      <p className="mb-1 font-semibold text-forest">{labels[active]} · {unit}</p>
      <ul className="flex flex-wrap gap-x-3 gap-y-1">{series.map(item => <li key={item.label} className="inline-flex items-center gap-1.5">
        <span className="size-2 shrink-0 rounded-full" style={{ background: item.color }} aria-hidden />
        {item.label} <strong>{item.exact?.[active] ?? number(item.values[active] ?? 0)}</strong>
      </li>)}</ul>
    </div>
  </div>
}

export function CurrencyPlot({ plots }: { plots: (PlotProps & { currency: string })[] }) {
  const [currency, select] = useState('')
  const plot = plots.find(item => item.currency === currency) ?? plots[0]
  if (!plot) return null
  return <div className="grid min-w-0 gap-2">
    {plots.length > 1 && <label className="flex items-center justify-end gap-2 text-xs text-muted">
      Currency
      <select className="min-h-11 rounded-field border border-line bg-surface px-2 text-sm text-forest"
        value={plot.currency} onChange={event => select(event.target.value)}>
        {plots.map(item => <option key={item.currency} value={item.currency}>{item.currency}</option>)}
      </select>
    </label>}
    <AnalyticsPlot key={plot.currency} {...plot} />
  </div>
}
