import type { ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, CalendarDays, ChartNoAxesColumnIncreasing, Clock3, MapPin, Users, UserRoundCheck, Wallet, type LucideIcon } from 'lucide-react'
import { StatusChart, statusColors } from '@/components/admin/report-charts'
import { dateLabel, dateOffset, statuses } from '@/lib/admin/report-filters'
import type { AnalyticsData } from '@/lib/admin/analytics'
import type { CountGroup } from '@/lib/admin/analytics-tourism'
import {
  ageLabels, arrivalCategories, bookingStatus, collectionTotals, days, displayMoney, groups, hours, lookup, moneyCents,
  number, percent, rate, sumGroups, utilizationTotals, visitLabel, visitLabels,
} from '@/lib/admin/analytics-values'
import { AnalyticsPlot, CurrencyPlot, type PlotSeries } from './analytics-plot'

const forest = '#247650'
const colors = [forest, '#367e81', '#8b7360', '#a76e26', '#78915e', '#85755c']

function SummaryCard({ title, value, note, Icon, change, points = false }: {
  title: string; value: ReactNode; note: string; Icon: LucideIcon; change?: number; points?: boolean
}) {
  const ChangeIcon = (change ?? 0) >= 0 ? ArrowUpRight : ArrowDownRight
  return <section className="admin-card grid min-w-0 content-start gap-1.5 p-3 sm:p-4">
    <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">{title}</h2>
      <span className="grid size-8 shrink-0 place-items-center rounded-field bg-sage text-forest sm:size-9"><Icon size={19} aria-hidden /></span>
    </div>
    <div className="min-w-0 text-2xl font-bold text-forest wrap-anywhere sm:text-[1.7rem]">{value}</div>
    <p className="text-xs text-muted">{note}</p>
    {change !== undefined && <p className="flex flex-wrap items-center gap-1 text-xs text-forest"><ChangeIcon size={14} aria-hidden />
      <strong>{change > 0 ? '+' : ''}{points ? number(Number(change.toFixed(1))) + ' pp' : percent(change)}</strong>
      <span className="text-muted">vs. previous period</span></p>}
  </section>
}

function Panel({ title, detail, children }: { title: string; detail: string; children: ReactNode }) {
  return <section className="admin-card grid min-w-0 content-start gap-3 p-4 md:p-5" aria-label={title}>
    <header><h2 className="text-lg font-bold text-forest">{title}</h2><p className="mt-0.5 text-xs text-muted">{detail}</p></header>
    {children}
  </section>
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="grid min-h-36 place-items-center py-4 text-center text-sm text-muted">{children}</p>
}

function HorizontalBars({ rows, unit, maximum }: { rows: (CountGroup & { details?: string })[]; unit: string; maximum?: number }) {
  if (!rows.length) return <Empty>No matching data in the selected period.</Empty>
  const max = maximum ?? (Math.max(...rows.map(row => row.count)) || 1)
  return <ul className="grid gap-2.5">
    {rows.map(({ label, count, details }, index) => <li key={index} title={details ?? `${label} · ${number(count)} ${unit}`} className="min-w-0">
      <div className="mb-1 flex items-start justify-between gap-2 text-xs"><span className="min-w-0 font-semibold wrap-anywhere">{label}</span>
        <strong className="shrink-0 text-forest">{unit === '%' ? percent(count) : number(count)}</strong></div>
      <div className="h-2 overflow-hidden rounded-full bg-sage/65" aria-hidden><div className="h-full rounded-full bg-forest/80" style={{ width: count / max * 100 + '%' }} /></div>
      {details && <p className="mt-0.5 text-xs text-muted">{details}</p>}
    </li>)}
  </ul>
}

const delta = (current: number, previous: number) => previous > 0 ? (current - previous) / previous * 100 : undefined
const cards = 'grid min-w-0 grid-cols-1 gap-3 min-[380px]:grid-cols-2 xl:[grid-template-columns:repeat(4,minmax(0,1fr))]'
const panels = 'grid min-w-0 gap-4 lg:grid-cols-2'
const statusColor = (status: string) => lookup(statusColors, status, '#657e69')

export function OverviewCharts({ data }: { data: Extract<AnalyticsData, { kind: 'overview' }> }) {
  const { bookings, revenue, utilization, tourism, period } = data
  const reservations = sumGroups(bookings.rows)
  const total = collectionTotals(revenue)
  const previous = collectionTotals(revenue, true)
  const mainCurrency = total.has('PHP') || !total.size ? 'PHP' : [...total.keys()][0]
  const main = total.get(mainCurrency)?.amount ?? BigInt(0)
  const last = previous.get(mainCurrency)?.amount ?? BigInt(0)
  const revenueDelta = last > 0 ? Number((main - last) * BigInt(1000) / last) / 10 : undefined
  const occupancy = utilizationTotals(utilization)
  const priorOccupancy = utilizationTotals(utilization, true)
  const labels = period.buckets.map(item => item.label)
  const bookingGroups = new Map(groups(bookings.rows, item => item.period, item => item.count).map(item => [item.label, item.count]))
  const mix = groups(bookings.rows, item => visitLabel(item.visit), item => item.count)
  const statusesPresent = [...new Set(bookings.rows.map(item => item.status))]
  const bookingStatusSeries = [...Object.keys(statuses), ...statusesPresent.filter(item => !Object.hasOwn(statuses, item))]
    .filter(status => statusesPresent.includes(status)).map((status): PlotSeries => {
      const counts = new Map(groups(bookings.rows.filter(item => item.status === status), item => item.period, item => item.count)
        .map(item => [item.label, item.count]))
      return { label: bookingStatus(status), color: statusColor(status), values: period.buckets.map(({ key }) => counts.get(key) ?? 0) }
    })
  const usage = utilization.filter(row => !row.previous).map(row => ({
    label: row.name, count: rate(row.booked, row.available) ?? 0,
    details: `${hours(row.booked)} of ${hours(row.available)} h booked · ${number(row.reservations)} reservations`,
  })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)).slice(0, 8)
  return <div className="grid min-w-0 gap-4">
    <div className={cards}>
      <SummaryCard title="Total reservations" value={number(reservations)} note="By booking creation date" Icon={CalendarDays} change={delta(reservations, bookings.previous)} />
      <SummaryCard title="Tourist arrivals" value={number(tourism.pax) + ' Pax'} note="Recorded check-ins and completed visits" Icon={Users} change={delta(tourism.pax, tourism.previousPax)} />
      <SummaryCard title="Verified revenue" value={<>{displayMoney(mainCurrency, main)}
        {[...total].filter(([currency]) => currency !== mainCurrency).map(([currency, value]) =>
          <small key={currency} className="block text-sm">{displayMoney(currency, value.amount)}</small>)}</>}
        note="Collected payments by payment date" Icon={Wallet} change={revenueDelta} />
      <SummaryCard title="Facility utilization" value={occupancy.percent === null ? 'Unavailable' : percent(occupancy.percent)}
        note={occupancy.available ? `${hours(occupancy.booked)} of ${hours(occupancy.available)} eligible hours` : 'No eligible facility hours'} Icon={Clock3} points
        change={occupancy.percent === null || priorOccupancy.percent === null ? undefined : occupancy.percent - priorOccupancy.percent} />
    </div>
    <div className={panels}>
      <Panel title="Reservation trend" detail="Reservations by booking date">
        <AnalyticsPlot labels={labels} unit="Reservations" series={[{ label: 'Bookings', color: forest, values: period.buckets.map(({ key }) => bookingGroups.get(key) ?? 0) }]} />
      </Panel>
      <Panel title="Revenue trend" detail="Verified collections by payment date and currency">
        {total.size > 0 ? <CurrencyPlot plots={[...total.keys()].map(currency => {
          const amounts = new Map(revenue.filter(row => !row.previous && row.currency === currency).map(row => [row.period, moneyCents(row.amount)]))
          const points = period.buckets.map(({ key }) => amounts.get(key) ?? BigInt(0))
          return { currency, labels, unit: currency === 'PHP' ? '₱' : currency, series: [{
            label: 'Collected', color: forest, values: points.map(value => Number(value) / 100), exact: points.map(value => displayMoney(currency, value)),
          }] }
        })} /> : <Empty>No verified collections in the selected period.</Empty>}
      </Panel>
      <Panel title="Facility utilization" detail="Top eight eligible facilities by share of scheduled hours booked">
        <HorizontalBars rows={usage} unit="%" maximum={100} />
      </Panel>
      <Panel title="Day Tour vs. Overnight" detail="Reservations grouped by recorded visit type">
        {mix.length ? <StatusChart total={reservations} segments={mix.map(item => ({ ...item,
          color: item.label === 'Day Tour' ? forest : item.label === 'Overnight' ? colors[1] : colors[2] }))} title="Visit type" /> :
          <Empty>No matching reservations.</Empty>}
      </Panel>
      <Panel title="Reservation status" detail="Current outcomes of bookings created in each period">
        <AnalyticsPlot labels={labels} series={bookingStatusSeries} kind="columns" unit="Reservations" />
      </Panel>
      <Panel title="Peak visit days" detail="Actual tourist arrivals grouped by day of the week">
        <AnalyticsPlot labels={days} kind="columns" unit="Pax" series={[{ label: 'Arrivals', color: forest,
          values: days.map((_, i) => tourism.weekdays.find(group => group.label === String(i + 1))?.count ?? 0) }]} />
      </Panel>
    </div>
  </div>
}

function monthKeys(start: string, end: string) {
  const months: string[] = []
  for (let month = start.slice(0, 7); month <= end.slice(0, 7); month = dateOffset(month + '-01', 32).slice(0, 7)) months.push(month)
  return months
}

export function TouristCharts({ data }: { data: Extract<AnalyticsData, { kind: 'tourists' }> }) {
  const { tourism, period } = data
  const knownOrigins = tourism.origins.filter(row => row.label !== 'Unrecorded origin')
  const first = knownOrigins[0]
  const ages = Object.entries(ageLabels).map(([key, label]) => ({ label, count: tourism.ages.find(item => item.label === key)?.count ?? 0 }))
  const admission = Object.entries(arrivalCategories).map(([key, label], index) => ({ label,
    count: tourism.admission.find(item => item.label === key)?.count ?? 0, color: colors[index] })).filter(row => row.count > 0)
  const labels = period.buckets.map(item => item.label)
  const visits = Object.entries(visitLabels).map(([key, label], i) => {
    const byPeriod = new Map(tourism.visits.filter(row => row.visit === key).map(row => [row.period, row.count]))
    return { label, color: colors[i], values: period.buckets.map(({ key }) => byPeriod.get(key) ?? 0) }
  }).filter(item => item.values.some(value => value > 0))
  const months = monthKeys(period.start, period.end)
  return <div className="grid min-w-0 gap-4">
    <div className={cards}>
      <SummaryCard title="Tourist arrivals" value={number(tourism.pax) + ' Pax'} note={number(tourism.arrivalBookings) + ' arrived reservations'} Icon={Users} change={delta(tourism.pax, tourism.previousPax)} />
      <SummaryCard title="Unique customers" value={number(tourism.customers)} note="Distinct booking customers who arrived" Icon={ChartNoAxesColumnIncreasing} />
      <SummaryCard title="Returning customers" value={number(tourism.returning)} note="A recorded arrival before this period" Icon={UserRoundCheck} />
      <SummaryCard title="Most common origin" value={first ? <span className="text-lg">{first.label}</span> : 'Unavailable'} note={first ? number(first.count) + (first.count === 1 ? ' customer' : ' customers') : 'No recorded customer origin'} Icon={MapPin} />
    </div>
    {!tourism.arrivalBookings && <Panel title="No arrivals recorded" detail="Tourist Analytics uses recorded Pax from check-ins and completed visits.">
      <p className="text-sm text-muted">Try another date range or clear the filters to see more visits.</p>
    </Panel>}
    <div className={panels}>
      <Panel title="Customer origins" detail="Top eight origins by unique customers">
        <HorizontalBars rows={tourism.origins.slice(0, 8)} unit="customers" />
      </Panel>
      <Panel title="Tourist arrivals over time" detail="Pax from recorded arrivals">
        <AnalyticsPlot labels={labels} unit="Pax" series={[{ label: 'Arrivals', color: forest,
          values: period.buckets.map((_, index) => visits.reduce((total, item) => total + item.values[index], 0)) }]} />
      </Panel>
      <Panel title="Booking customer age groups" detail="Unique booking customers by age at their first arrival in this period">
        {ages.slice(0, -1).some(item => item.count) ? <AnalyticsPlot labels={ages.map(item => item.label)} kind="columns" unit="Customers"
          series={[{ label: 'Booking customers', color: forest, values: ages.map(item => item.count) }]} /> :
          <Empty>No recorded ages for booking customers in this period.</Empty>}
      </Panel>
      <Panel title="Recorded admission categories" detail="Booked party breakdown for reservations that arrived">
        {admission.some(item => item.label !== arrivalCategories.unrecorded) ? <StatusChart total={tourism.pax} title="Admission categories in Pax" segments={admission} /> :
          <Empty>No reliable guest admission breakdown in this period.</Empty>}
      </Panel>
      <Panel title="Arrivals by visit type" detail="Day Tour, Overnight, and unrecorded visit types in Pax">
        <AnalyticsPlot labels={labels} kind="columns" unit="Pax" series={visits} />
      </Panel>
      <Panel title="New and returning customers" detail="Unique customers grouped by their first arrival in the selected period">
        <AnalyticsPlot labels={labels} kind="columns" unit="Customers" series={[false, true].map((returning, index) => {
          const counts = new Map(tourism.cohorts.filter(row => row.returning === returning).map(row => [row.period, row.count]))
          return { label: returning ? 'Returning' : 'New', color: colors[index], values: period.buckets.map(({ key }) => counts.get(key) ?? 0) }
        })} />
      </Panel>
      <Panel title="Tourism seasonality" detail="Recorded Pax by month within the selected dates">
        <AnalyticsPlot labels={months.map(month => dateLabel(month + '-01', { month: 'short', year: '2-digit' }))}
          kind="columns" unit="Pax" series={[{ label: 'Arrivals', color: forest, values: months.map(month => tourism.months.find(item => item.label === month)?.count ?? 0) }]} />
      </Panel>
    </div>
  </div>
}
