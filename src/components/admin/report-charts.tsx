const forest = '#247650'
const paper = '#fffefa'

export function TrendChart({ points, basis }: { points: { label: string; count: number }[]; basis: string }) {
  const maximum = Math.max(4, Math.ceil(Math.max(...points.map(point => point.count)) / 4) * 4)
  const plot = points.map(({ count }, i) => ({
    x: points.length === 1 ? 184 : 22 + i * 324 / (points.length - 1),
    y: 150 - count * 132 / maximum,
  }))
  const line = plot.map(({ x, y }) => x + ',' + y).join(' ')
  const summary = points.map(point => point.label + ': ' + point.count).join('; ')
  const first = plot[0]
  const last = plot.at(-1)!
  return <><svg className="admin-trend" viewBox="0 0 358 179" role="img" aria-label={`${basis} reservation totals. ${summary}`}>
    {[0, 1, 2, 3, 4].map(step => {
      const y = 150 - step * 33
      return <g key={step}><line x1="22" x2="346" y1={y} y2={y} stroke="#e1e6da" /><text x="4" y={y + 3}>{step * maximum / 4}</text></g>
    })}
    {plot.length > 1 && <><polygon points={first.x + ',150 ' + line + ' ' + last.x + ',150'} fill="#e8f0e2" /><polyline points={line} fill="none" stroke={forest} strokeWidth="2.5" strokeLinejoin="round" /></>}
    {plot.map(({ x, y }, i) => <circle key={i} cx={x} cy={y} r="3.8" fill={paper} stroke={forest} strokeWidth="1.8"><title>{points[i].label + ': ' + points[i].count}</title></circle>)}
    {plot.map(({ x }, i) => {
      const step = Math.ceil(plot.length / (points.some(point => point.label.includes('–')) ? 3 : 7))
      if (i % step !== 0 && i !== plot.length - 1) return null
      if (i === plot.length - 1 && i % step !== 0 && (i - 1) % step === 0 && plot.length > 3) return null
      return <text key={i} x={x} y="171" textAnchor={i === 0 && plot.length > 1 ? 'start' : i === plot.length - 1 && plot.length > 1 ? 'end' : 'middle'}>{points[i].label}</text>
    })}
  </svg><p className="admin-chart-caption"><span />Reservations by {basis.toLowerCase()}</p></>
}

export const statusColors = { confirmed: '#247650', pending: '#bd812f', checked_in: '#367e81', checked_out: '#7da480', cancelled: '#9c998b', no_show: '#9c6959', rejected: '#9d4e41' }
type Segment = { label: string; count: number; color: string }

export function StatusChart({ segments, total, title = 'Reservations by status' }: { segments: Segment[]; total: number; title?: string }) {
  const circumference = 2 * Math.PI * 41
  return <><svg className="admin-donut" viewBox="0 0 104 104" role="img" aria-label={`${title}, ${total} total. ${segments.map(segment => segment.label + ': ' + segment.count).join(', ')}`}>
    <circle cx="52" cy="52" r="41" fill="none" stroke="#e7ecdf" strokeWidth="11" />
    {segments.map((segment, i) => {
      if (!segment.count) return null
      const length = segment.count / total * circumference
      const start = segments.slice(0, i).reduce((sum, previous) => sum + previous.count, 0) / total * circumference
      const gap = Math.min(2.6, length * .18)
      return <circle key={segment.label} cx="52" cy="52" r="41" fill="none" stroke={segment.color} strokeWidth="11" strokeDasharray={`${length - gap} ${circumference - length + gap}`} strokeDashoffset={-start} transform="rotate(-90 52 52)">
        <title>{`${segment.label} · ${segment.count}`}</title>
      </circle>
    })}
    <text x="52" y="54" textAnchor="middle" className="admin-donut-number">{total}</text><text x="52" y="70" textAnchor="middle">Total</text>
  </svg><ChartLegend segments={segments} /></>
}

function ChartLegend({ segments }: { segments: Segment[] }) {
  return <ul className="admin-legend">{segments.map(segment => <li key={segment.label}><i style={{ background: segment.color }} /><span>{segment.label}</span><b>{segment.count}</b></li>)}</ul>
}

const originColors = ['#1e6046', '#508461', '#a1b98e', '#bf8439', '#b9c597', '#6f9a84']
const polarPoint = (radius: number, angle: number) => `${91 + radius * Math.cos(angle)},${91 + radius * Math.sin(angle)}`

export function OriginChart({ origins }: { origins: { label: string | null; count: number }[] }) {
  const recorded = origins.filter(origin => origin.label !== null)
  const head = recorded.slice(0, 6)
  const remainder = recorded.slice(6).reduce((sum, origin) => sum + origin.count, 0)
  const unrecorded = origins.find(origin => origin.label === null)
  const segments = head.map((origin, i) => ({ label: origin.label!, count: origin.count, color: originColors[i] }))
  if (remainder) segments.push({ label: 'Other recorded origins', count: remainder, color: '#657e69' })
  if (unrecorded) segments.push({ label: 'Unrecorded origin', count: unrecorded.count, color: '#a09e91' })
  const maximum = Math.max(3, Math.ceil(Math.max(...segments.map(segment => segment.count)) / 3) * 3)
  const stepAngle = Math.PI * 2 / segments.length
  return <div className="admin-origins-chart"><svg viewBox="0 0 182 182" role="img" aria-label={'Customer origins polar-area chart. ' + segments.map(segment => segment.label + ': ' + segment.count).join(', ')}>
    <defs><pattern id="admin-unrecorded-hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="4" fill="#a09e91" /><line x1="0" x2="0" y1="0" y2="4" stroke={paper} strokeWidth="1" /></pattern></defs>
    {segments.map((segment, i) => {
      const start = i * stepAngle - Math.PI / 2
      const radius = 83 * segment.count / maximum
      const fill = segment.label === 'Unrecorded origin' ? 'url(#admin-unrecorded-hatch)' : segment.color
      return segments.length === 1 ? <circle key={i} cx="91" cy="91" r={radius} fill={fill} /> :
        <path key={i} d={`M91,91 L${polarPoint(radius, start)} A${radius},${radius} 0 0 1 ${polarPoint(radius, start + stepAngle)} Z`} fill={fill} stroke={paper} strokeWidth=".9" />
    })}
    {[1, 2, 3].map(step => <g key={step}><circle cx="91" cy="91" r={83 * step / 3} fill="none" stroke="#c6d1bf" strokeWidth=".9" /><text x="84" y={94 - 83 * step / 3} textAnchor="end" stroke={paper} strokeWidth="3" paintOrder="stroke">{maximum * step / 3}</text></g>)}
    {segments.map((_, i) => <line key={i} x1="91" y1="91" x2={polarPoint(83, i * stepAngle - Math.PI / 2).split(',')[0]} y2={polarPoint(83, i * stepAngle - Math.PI / 2).split(',')[1]} stroke="#c6d1bf" strokeWidth=".8" />)}
  </svg><div><p className="admin-secondary">Number of Customers</p><ChartLegend segments={segments} /></div></div>
}
