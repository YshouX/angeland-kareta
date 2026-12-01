'use client'

import { useEffect, useState } from 'react'
import { CalendarDays, Clock3, House, LogIn, LogOut, ReceiptText, TriangleAlert } from 'lucide-react'
import { ReservationCalendar } from '@/components/shared/reservation-calendar'
import { Skeleton } from '@/components/ui/skeleton'
import { dateLabel } from '@/lib/admin/report-filters'
import { pesos } from '@/lib/customer/balance'
import { defaultVisitDates, visitDuration, type CalendarAvailability, type VisitDates } from '@/lib/customer/facility-availability-options'
import { visitTypes, visitWindow, type VisitType } from '@/lib/customer/facility-options'

const labels = ['Available', 'Fully Booked', 'Uncertain Conditions']
const colors = ['bg-card', 'bg-[#FDE8E7]', 'bg-[#FFF1DB]']
const money = (cents: number) => pesos(BigInt(cents))

export function BookingCalendar({ facility, type, today, range, onSelect, onReady }: {
  facility: { id: string; name: string }
  type: VisitType
  today: string
  range: VisitDates
  onSelect: (range: VisitDates) => void
  onReady: (ready: boolean) => void
}) {
  const [month, setMonth] = useState((range.from || today).slice(0, 7) + '-01')
  const [revision, setRevision] = useState(0)
  const [response, setResponse] = useState<{ key: string; data?: CalendarAvailability }>()
  const query = new URLSearchParams({ facility: facility.id, visit: type, month, arrival: range.from, departure: range.to }).toString()
  const key = query + ':' + revision
  const settled = response?.key === key
  const data = settled ? response.data : undefined
  const estimate = data?.estimate
  const window = range.from && (type === 'day_tour' || range.to) ? visitWindow(type, range.from, range.to || undefined) : null
  const schedule = visitTypes[type]

  useEffect(() => {
    const source = new EventSource('/api/customer/facilities/availability/events')
    let timer: ReturnType<typeof setTimeout> | undefined
    let connected = false
    const update = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        onReady(false)
        setRevision(value => value + 1)
      }, 180)
    }
    source.addEventListener('availability-updated', update)
    source.addEventListener('ready', () => {
      if (connected) update()
      connected = true
    })
    return () => { source.close(); clearTimeout(timer) }
  }, [onReady])

  useEffect(() => {
    const abort = new AbortController()
    fetch('/api/customer/facilities/availability?' + query, { signal: abort.signal })
      .then(async result => {
        if (!result.ok) throw Error('Calendar unavailable')
        const data: CalendarAvailability = await result.json()
        if (!abort.signal.aborted) setResponse({ key, data })
      })
      .catch(() => { if (!abort.signal.aborted) setResponse({ key }) })
    return () => abort.abort()
  }, [key, query])

  useEffect(() => { onReady(estimate?.available === true) }, [estimate, onReady])

  function choose(day: string) {
    if (type === 'overnight' && range.from && day > range.from) onSelect({ from: range.from, to: day })
    else onSelect(defaultVisitDates(type, day))
  }

  const arrivalDate = range.from ? dateLabel(range.from) : ''
  const checkoutDate = window ? dateLabel(window.departure) : ''
  const summary = [
    { Icon: House, label: 'Facility', value: facility.name },
    { Icon: CalendarDays, label: 'Visit type', value: schedule.label },
    { Icon: LogIn, label: 'Arrival', value: arrivalDate ? arrivalDate + ' · ' + schedule.arrival : 'Choose a date' },
    { Icon: LogOut, label: type === 'overnight' ? 'Checkout' : 'Departure',
      value: checkoutDate ? checkoutDate + ' · ' + schedule.departure : 'Choose a date' },
    { Icon: Clock3, label: 'Duration', value: window ? visitDuration(type, window.nights) : '—' },
    { Icon: ReceiptText, label: 'Facility rate', value: estimate?.rate == null ? '—' : money(estimate.rate) + (type === 'overnight' ? ' / night' : '') },
  ]
  const advisories = estimate?.advisories ?? data?.advisories ?? []

  return <div className="@container">
    <div className="grid items-start gap-4 @3xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div className="grid min-w-0 gap-2">
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 rounded-lg border border-line bg-card px-3 py-1">
          <p className="flex items-center gap-2 text-sm font-semibold text-forest" aria-live="polite">
            <CalendarDays size={17} className="shrink-0" aria-hidden />
            {type === 'overnight' && arrivalDate ? <span className="flex flex-wrap gap-x-3">
              <span className="whitespace-nowrap">Arrival {arrivalDate}</span>
              {checkoutDate && <span className="whitespace-nowrap">Checkout {checkoutDate}</span>}
            </span> : arrivalDate || 'Visit date'}
          </p>
          {range.from && <button type="button" className="min-h-11 text-sm font-semibold text-forest hover:underline"
            onClick={() => onSelect({ from: '', to: '' })}>Clear dates</button>}
        </div>
        <p className="text-sm text-muted">{type === 'overnight'
          ? range.from
            ? 'Choose a later checkout to extend your stay. A checkout marked Fully Booked would overlap another booking.'
            : 'Choose an available arrival date. Checkout is set to noon the next day.'
          : 'Choose an available visit date.'}</p>
        <ReservationCalendar range={range} today={today} min={today} max="9999-12-30" bookingDays={data?.days}
          selectionValid={estimate?.available} onDaySelect={choose}
          onMonthChange={next => { onReady(false); setMonth(next) }} />
        <ul aria-label="Availability legend" className="flex flex-wrap gap-x-3 gap-y-2 text-xs">
          {labels.map((label, index) => <li key={label} className="flex items-center gap-1.5">
            <span aria-hidden className={'size-3.5 rounded-sm border border-line ' + colors[index]} />{label}
          </li>)}
        </ul>
        {!settled && <div role="status"><span className="sr-only">Checking availability</span><Skeleton className="h-4 w-40" /></div>}
        {settled && !data && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-error">
          Calendar availability could not be loaded. <button type="button" className="customer-button min-h-11!"
            onClick={() => setRevision(value => value + 1)}>Retry</button>
        </div>}
      </div>
      <section aria-label="Your Visit" className="grid min-w-0 gap-3 rounded-lg border border-line bg-card p-3 sm:p-4">
        <h3 className="font-bold text-forest">Your Visit</h3>
        <dl className="grid gap-2 text-sm">
          {summary.map(({ Icon, label, value }) => <div className="flex items-start gap-2" key={label}>
            <Icon size={16} className="mt-0.5 shrink-0 text-forest" aria-hidden />
            <div className="min-w-0"><dt className="text-xs text-muted">{label}</dt><dd className="font-semibold wrap-anywhere">{value}</dd></div>
          </div>)}
          <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-2">
            <dt>Estimated rental</dt><dd className="font-bold text-forest">{estimate?.total == null ? '—' : money(estimate.total)}</dd>
          </div>
        </dl>
        {estimate?.reason && <p role="alert" className="text-sm text-error">{estimate.reason}</p>}
        {estimate?.checkoutBookedForArrival && <p className="text-sm text-muted">
          Checkout is available at {schedule.departure}. The facility is fully booked for a new overnight arrival that day.
        </p>}
        {advisories.length > 0 && <div className="flex items-start gap-2 rounded-lg bg-[#FFF1DB] p-2 text-sm text-[#713d0b]">
          <TriangleAlert size={17} className="mt-0.5 shrink-0" aria-hidden />
          <ul className="grid gap-1">{advisories.map(advisory => <li key={advisory} className="wrap-anywhere">{advisory}</li>)}</ul>
        </div>}
        <p className="text-xs text-muted">All times are Philippine time.</p>
      </section>
    </div>
  </div>
}
