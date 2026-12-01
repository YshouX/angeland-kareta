'use client'

import { useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { Popover } from 'radix-ui'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { ReservationEmpty } from '@/components/admin/reservation-workspace'
import { availabilityLabels, calendarMidnight, calendarStatuses, layoutBookings, type CalendarQuery, type SlotAvailability } from '@/lib/admin/facility-schedule'
import type { FacilitySchedule, ScheduleBooking } from '@/lib/admin/facility-schedule-data'
import { facilityCategories } from '@/lib/customer/facility-options'

export type ScheduleDay = { date: string; label: string; weekday: string; number: string; weekend: boolean; today: boolean }
type ScheduleProps = { rows: FacilitySchedule[]; days: ScheduleDay[]; until: string; view: CalendarQuery['view'] | 'range'; date: string }
const hours = ['00:00', '04:00', '08:00', '12:00', '16:00', '20:00']

function AvailabilityStatus({ status, timeline = false }: { status: SlotAvailability; timeline?: boolean }) {
  if (timeline && status === 'available') return <span className="facility-calendar-open" title="Available">
    <span aria-hidden="true">—</span><span className="sr-only">Available</span>
  </span>
  return <span className="facility-calendar-availability" data-availability={status}>{availabilityLabels[status]}</span>
}

function BookingBlock({ booking, facility, style }: { booking: ScheduleBooking; facility: string; style?: CSSProperties }) {
  const status = calendarStatuses[booking.status]
  const label = `Reservation ${booking.reference}`
  const trigger = <button type="button" data-focus-inset className="facility-calendar-block" data-booking-status={booking.status}
      data-reservation={booking.reference} style={style}
      aria-label={`${booking.reference}, ${booking.name}, ${facility}, ${booking.visitLabel}, ${status}, ${booking.arrival} to ${booking.departure}`}>
      <strong>{booking.reference}<span> · {booking.name}</span></strong>
      <span>{booking.visitLabel} · {status}</span>
      <span className="text-[11px]">{booking.times}</span>
    </button>
  const details = <>
      <div className="min-w-0 pe-11">
        <p className="wrap-anywhere font-bold text-forest">{booking.reference}</p>
        <p className="wrap-anywhere font-semibold">{booking.name}</p>
        <p className="wrap-anywhere text-sm text-muted">{facility}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="facility-calendar-status" data-booking-status={booking.status}>{status}</span>
        <span>{booking.visitLabel} · {booking.duration}{booking.pax !== null && ' · ' + booking.pax + ' Pax'}</span>
      </div>
      <dl className="grid gap-2 border-t border-line pt-3 text-sm">
        <div><dt className="font-semibold text-muted">Arrival</dt><dd>{booking.arrival}</dd></div>
        <div><dt className="font-semibold text-muted">Departure</dt><dd>{booking.departure}</dd></div>
      </dl>
      <Button asChild className="w-full gap-2"><Link href={booking.href}>View Reservation <ArrowRight size={16} aria-hidden /></Link></Button>
    </>
  if (!style) return <Dialog>
    <DialogTrigger asChild>{trigger}</DialogTrigger>
    <DialogContent className="max-w-[min(21rem,calc(100%-24px))]! gap-3 bg-field p-4" data-reservations-pause="true">
      <DialogTitle className="sr-only">{label}</DialogTitle>
      <DialogDescription className="sr-only">Scheduled booking details</DialogDescription>
      {details}
    </DialogContent>
  </Dialog>
  return <Popover.Root>
    <Popover.Trigger asChild>{trigger}</Popover.Trigger>
    <Popover.Portal><Popover.Content className="facility-calendar-popover grid gap-3" aria-label={label} data-reservations-pause="true"
      side="left" align="start" sideOffset={8} collisionPadding={12} hideWhenDetached>
      {details}
      <Popover.Close type="button" className="facility-calendar-icon absolute top-2 end-2" aria-label="Close booking details"><X size={17} aria-hidden /></Popover.Close>
    </Popover.Content></Popover.Portal>
  </Popover.Root>
}

function DesktopSchedule({ rows, days, until, view }: Omit<ScheduleProps, 'date'>) {
  const dayView = view === 'day'
  const columns = dayView ? hours.map(hour => ({ ...days[0], heading: hour })) : days.map(day => ({ ...day, heading: day.number }))
  const start = calendarMidnight(days[0].date)
  const end = calendarMidnight(until)
  const gridStyle = { '--calendar-columns': columns.length } as CSSProperties
  return <div className="facility-calendar-scroll" role="region" aria-label="Facility timeline" tabIndex={0} data-focus-inset>
    <div className="facility-calendar-grid" style={gridStyle} data-view={view}>
      <div className="facility-calendar-grid-header">
        <div className="facility-calendar-name">Facility</div>
        <div className="facility-calendar-columns">
          {columns.map(column => <div className="facility-calendar-column-label" key={column.date + column.heading} data-date={column.date}
            data-weekend={column.weekend} data-today={column.today} aria-current={column.today && !dayView ? 'date' : undefined}>
            {dayView ? <b>{column.heading}</b> : <><span>{column.weekday}</span><b>{column.heading}</b></>}
          </div>)}
        </div>
      </div>
      {Object.entries(facilityCategories).map(([category, label]) => {
        const group = rows.filter(row => row.category === category)
        if (!group.length) return null
        return <section key={category} aria-label={label}>
          <div className="facility-calendar-category"><h3>{label}</h3></div>
          {group.map(row => {
            const blocks = layoutBookings(row.bookings, start, end)
            const lanes = Math.max(1, ...blocks.map(block => block.lane + 1))
            return <article key={row.id} className="facility-calendar-row" aria-label={row.name}>
              <div className="facility-calendar-name"><h4 className="font-semibold">{row.name}</h4></div>
              <div className="facility-calendar-track">
                <div className="facility-calendar-columns facility-calendar-cells">
                  {columns.map((column, index) => <div key={column.date + column.heading} data-weekend={column.weekend}
                    data-today={column.today} data-availability={row.availability[dayView ? 0 : index]} aria-hidden="true" />)}
                </div>
                <div className="facility-calendar-lanes" style={{ '--calendar-lanes': lanes } as CSSProperties}>
                  {blocks.map(({ booking, left, width, lane }) => <BookingBlock key={booking.id} facility={row.name} booking={booking}
                    style={{ left: `${left}%`, width: `${width}%`, '--calendar-lane': lane } as CSSProperties} />)}
                </div>
                <div className="facility-calendar-holds" aria-hidden="true">
                  {layoutBookings(row.holds, start, end).map(({ booking, left, width }) =>
                    <span key={`${booking.start}:${booking.end}`} style={{ left: `${left}%`, width: `${width}%` }} />)}
                </div>
                <div className={`facility-calendar-slots ${dayView ? '' : 'facility-calendar-columns'}`}>
                  {days.map((day, index) => <div key={day.date} className="facility-calendar-slot" data-date={day.date}>
                    <span className="sr-only">{day.label} </span>
                    <AvailabilityStatus status={row.availability[index]} timeline />
                    {!!row.advisories[index]?.length && <p className="break-words rounded bg-[#FFF1DB] p-1 text-xs text-[#713d0b]">
                      {row.advisories[index].join(' · ')}
                    </p>}
                  </div>)}
                </div>
              </div>
            </article>
          })}
        </section>
      })}
    </div>
  </div>
}

function ScheduleAgenda({ rows, days, date }: Pick<ScheduleProps, 'rows' | 'days' | 'date'>) {
  const [selected, setSelected] = useState(date)
  const index = Math.max(0, days.findIndex(day => day.date === selected))
  const day = days[index]
  const start = calendarMidnight(day.date)
  const end = start + 86_400_000
  return <div className="facility-calendar-agenda">
    {days.length > 1 && <div className="facility-calendar-agenda-picker">
      <button type="button" className="facility-calendar-icon" aria-label="Previous agenda day" disabled={index === 0}
        onClick={() => setSelected(days[index - 1].date)}><ChevronLeft size={18} aria-hidden /></button>
      <label className="min-w-0"><span className="sr-only">Agenda date</span>
        <select className="facility-calendar-select w-full" value={day.date} onChange={event => setSelected(event.target.value)}>
          {days.map(option => <option key={option.date} value={option.date}>{option.label}{option.today ? ' · Today' : ''}</option>)}
        </select>
      </label>
      <button type="button" className="facility-calendar-icon" aria-label="Next agenda day" disabled={index === days.length - 1}
        onClick={() => setSelected(days[index + 1].date)}><ChevronRight size={18} aria-hidden /></button>
    </div>}
    {Object.entries(facilityCategories).map(([category, label]) => {
      const group = rows.filter(row => row.category === category)
      if (!group.length) return null
      return <section key={category} className="facility-calendar-agenda-section">
        <h3 className="font-bold text-forest">{label}</h3>
        {group.map(row => {
          const bookings = row.bookings.filter(booking => booking.start < end && booking.end > start).sort((a, b) => a.start - b.start)
          return <article key={row.id} className="facility-calendar-agenda-row" aria-label={row.name}>
            <header><h4 className="font-semibold wrap-anywhere">{row.name}</h4><AvailabilityStatus status={row.availability[index]} /></header>
            {!!row.advisories[index]?.length && <p className="break-words rounded bg-[#FFF1DB] p-2 text-xs text-[#713d0b]">{row.advisories[index].join(' · ')}</p>}
            {bookings.map(booking => <BookingBlock key={booking.id} facility={row.name} booking={booking} />)}
            {!bookings.some(booking => booking.status === 'confirmed' || booking.status === 'checked_in') &&
              row.holds.some(hold => hold.start < end && hold.end > start) &&
              <p className="text-xs text-muted">This day includes held time.</p>}
          </article>
        })}
      </section>
    })}
  </div>
}

export function FacilityScheduleResults(props: ScheduleProps) {
  if (!props.rows.length) return <ReservationEmpty Icon={CalendarDays} title="No facilities match these filters"
    description="Choose another facility or category, or reset the calendar filters." />
  return <>
    <div className="facility-calendar-desktop"><DesktopSchedule {...props} /></div>
    <ScheduleAgenda key={`${props.view}:${props.date}:${props.until}`} {...props} />
    <footer className="facility-calendar-footer">
      <span>{props.rows.length} {props.rows.length === 1 ? 'facility' : 'facilities'}</span>
      <span>{props.rows.some(row => row.bookings.length) ? 'Select a booking for details' : 'No booking blocks match this period and display filters'}</span>
    </footer>
  </>
}
