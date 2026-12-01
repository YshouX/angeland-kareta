import type { Metadata } from 'next'
import { websitePageTitle } from '@/lib/public-website'
import { Suspense } from 'react'
import { LiveReservationWorkspace } from '@/components/admin/live-reservation-workspace'
import { ReservationPanel } from '@/components/admin/reservation-workspace'
import { canUse, requireWorkspace } from '@/lib/admin/staff-auth'
import { dateLabel, manilaDate, type SearchParams } from '@/lib/admin/report-filters'
import { availabilityLabels, calendarPeriod, calendarRangeLabel, calendarStatuses, readCalendar, weekday } from '@/lib/admin/facility-schedule'
import { loadFacilitySchedule } from '@/lib/admin/facility-schedule-data'
import { customerDb } from '@/lib/customer/db'
import { FacilityConditionsPanel } from './conditions'
import { AvailabilityControls } from './availability-controls'
import { FacilityScheduleResults } from './schedule'
import { ScheduleLoading } from './schedule-skeleton'
import './availability.css'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Reservations · Facility schedule') }
}
type Props = { searchParams: Promise<SearchParams> }

export default function AvailabilityPage({ searchParams }: Props) {
  return <LiveReservationWorkspace current="/admin/availability">
    <Suspense fallback={<ScheduleLoading />}><Availability searchParams={searchParams} /></Suspense>
  </LiveReservationWorkspace>
}

async function Availability({ searchParams }: Props) {
  const actor = await requireWorkspace('reservations.view')
  const today = manilaDate()
  const query = readCalendar(await searchParams, today)
  const canEditConditions = canUse(actor, 'facilities.edit')
  const [{ rows, choices, facility }, conditions] = await Promise.all([
    loadFacilitySchedule(query),
    canEditConditions ? customerDb().facilityCondition.findMany({ orderBy: [{ endsOn: 'desc' }, { id: 'desc' }] }) : [],
  ])
  const period = calendarPeriod(query)
  const last = period.end
  const crossYear = period.start.slice(0, 4) !== last.slice(0, 4)
  const label = query.range ? calendarRangeLabel(query.range)
    : query.view === 'month' ? dateLabel(period.start, { month: 'long', year: 'numeric' })
    : query.view === 'day' ? dateLabel(period.start, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })
      : `${dateLabel(period.start, { day: 'numeric', month: 'short', ...(crossYear && { year: 'numeric' }) })} – ${dateLabel(last)}`
  const days = period.days.map(date => ({ date, label: dateLabel(date, { weekday: 'short', day: 'numeric', month: 'short', ...(query.range && { year: 'numeric' }) }),
    weekday: dateLabel(date, { weekday: 'short' }),
    number: query.range ? dateLabel(date, { day: 'numeric', month: 'short', ...(crossYear && { year: 'numeric' }) }) : date.slice(-2).replace(/^0/, ''),
    weekend: weekday(date) === 0 || weekday(date) === 6, today: date === today }))
  return <div className="grid gap-3">
    {canEditConditions && <FacilityConditionsPanel facilities={choices} today={today} conditions={conditions.map(condition => ({
      id: String(condition.id), facility: condition.facilityId?.toString() ?? '', from: condition.startsOn.toISOString().slice(0, 10),
      to: condition.endsOn.toISOString().slice(0, 10), advisory: condition.advisory, restricted: condition.restrictBooking,
    }))} />}
    <ReservationPanel>
    <AvailabilityControls query={{ ...query, facility }} periodLabel={label} today={today} facilities={choices}>
      <div className="facility-calendar-legend">
        <ul aria-label="Reservation status legend">
          {Object.entries(calendarStatuses).map(([status, caption]) => <li key={status}>
            <i data-booking-status={status} aria-hidden="true" />{status === 'pending' ? 'Pending (dates stay open)' : caption}
          </li>)}
        </ul>
        <ul aria-label="Facility availability legend">
          {Object.entries(availabilityLabels).map(([status, caption]) => <li key={status}>
            <span className="facility-calendar-availability" data-availability={status}>{caption}</span>
          </li>)}
        </ul>
      </div>
      <FacilityScheduleResults rows={rows} days={days} until={period.until}
        view={query.range ? (period.days.length === 1 ? 'day' : 'range') : query.view} date={query.date} />
    </AvailabilityControls>
    </ReservationPanel>
  </div>
}
