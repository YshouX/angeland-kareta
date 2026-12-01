import Link from 'next/link'
import { ArrowRight, CalendarDays, CalendarX, ChevronLeft, ChevronRight, CircleCheck, CircleX, ClipboardList, Clock, House, MessageSquareText, SearchX, Users } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { manilaDate } from '@/lib/admin/report-filters'
import { pesos } from '@/lib/customer/balance'
import { replacementOptions, requestFormBooking } from '@/lib/customer/reservation-form-data'
import { reservationRequestPolicy } from '@/lib/customer/reservation-policy'
import { dateText, requestLabels, requestStatusLabel, reservationHref, reservationStatusLabel, timeText, visitLabel, type ReservationFilters } from '@/lib/customer/reservation-options'
import { loadReplacementFacilities, type loadReservationList, type loadReservationRequests } from '@/lib/customer/reservations'
import { FacilityPhoto } from './facility-photo'
import { ReservationRequestForm, WithdrawRequest } from './reservation-request-form'
import { StatusBadge } from './status-badge'

type Booking = Awaited<ReturnType<typeof loadReservationList>>['rows'][number]
type RequestRow = Awaited<ReturnType<typeof loadReservationRequests>>['rows'][number]

export function VisitPeriod({ start, end }: { start: Date; end: Date }) {
  const arrival = dateText(start)
  const departure = dateText(end)
  return <>
    <strong>{arrival}{arrival !== departure && <> – {departure}</>}</strong>
    <small>{timeText(start)} – {timeText(end)}</small>
  </>
}

export function EmptyReservations({ filters, total }: { filters: ReservationFilters; total: number }) {
  const filtered = !!(filters.q || filters.status || filters.visit || filters.from)
  const requests = filters.tab === 'requests'
  const title = filtered ? 'No matching reservations' : requests ? 'No requests yet' :
    !total ? 'No reservations yet' : filters.tab === 'history' ? 'No past reservations' : 'No current reservations'
  const Icon = filtered ? SearchX : requests ? ClipboardList : CalendarDays
  return <div className="customer-panel reservation-empty">
    <div className="reservation-empty-icon"><Icon size={23} aria-hidden="true" /></div>
    <h2>{title}</h2>
    <p>{filtered ? 'Try another search or clear your filters.' :
      requests ? 'Your submitted change, extension, and cancellation requests will appear here.' :
      !total ? 'Explore the park’s facilities to plan your visit.' :
      filters.tab === 'history' ? 'Completed, cancelled, and no-show reservations will appear here.' : 'Pending, confirmed, and ongoing reservations will appear here.'}</p>
    {!total && !filtered && <Link className="customer-button customer-primary" href="/customer/facilities">Browse Facilities<ChevronRight size={16} /></Link>}
  </div>
}

function DetailLink({ filters, id, reference, label = 'View Details' }: { filters: ReservationFilters; id: bigint; reference: string; label?: string }) {
  const Icon = filters.tab === 'requests' ? ArrowRight : ChevronRight
  return <Link className="customer-button reservation-detail-link" href={reservationHref(filters, id.toString())}
    aria-label={label + ' for ' + reference}>{label}<Icon size={16} aria-hidden="true" /></Link>
}

export function ReservationList({ rows, filters }: { rows: Booking[]; filters: ReservationFilters }) {
  return <table className="customer-panel reservation-table" aria-label={filters.tab === 'history' ? 'Past reservations' : 'Current reservations'} role="table">
    <thead role="rowgroup"><tr role="row">
      {['Reservation', 'Facility', 'Visit period', 'Pax', 'Estimated amount', 'Action'].map(label => <th role="columnheader" scope="col" key={label}>{label}</th>)}
    </tr></thead>
    <tbody role="rowgroup">{rows.map(row => <tr key={row.id.toString()} role="row">
      <th scope="row" role="rowheader" className="reservation-reference-cell">
        <div><strong>{row.referenceCode}</strong><StatusBadge status={reservationStatusLabel(row.reservationStatus)} /></div>
      </th>
      <td className="reservation-facility" role="cell"><div className="reservation-facility-cell">
        {row.photo ? <FacilityPhoto photo={row.photo} className="facility-photo reservation-thumb" sizes="44px" /> :
          <span className="reservation-thumb reservation-thumb-fallback" aria-hidden="true"><House size={20} /></span>}
        <span className="reservation-cell-name"><strong>{row.facilities[0] ?? 'Facility unavailable'}</strong>
          <small>{visitLabel(row.visitType)}{row.facilities.length > 1 && <span className="reservation-more">+{row.facilities.length - 1} more</span>}</small>
        </span>
      </div></td>
      <td className="reservation-period-cell" role="cell"><VisitPeriod start={row.bookedStartAt} end={row.bookedEndAt} /></td>
      <td className="reservation-pax-cell" role="cell">{row.guestCount === null ? '—' : row.guestCount + ' Pax'}</td>
      <td className="reservation-estimate" role="cell"><small>Estimated amount</small>
        <strong>{row.payment.total === null ? 'Unavailable' : pesos(row.payment.total)}</strong>
      </td>
      <td className="reservation-action-cell" role="cell"><DetailLink filters={filters} id={row.id} reference={row.referenceCode} /></td>
    </tr>)}</tbody>
  </table>
}

export async function ReservationRequests({ rows, filters }: { rows: RequestRow[]; filters: ReservationFilters }) {
  const needsReplacements = rows.some(({ type, status, reservation }) =>
    type === 'change' && status === 'pending' && reservation.reservationStatus === 'pending' && !reservation.submissionKey)
  const replacements = needsReplacements ? await loadReplacementFacilities() : []
  const now = new Date()
  const policy = reservationRequestPolicy()
  return <div className="reservation-request-list">
    {rows.map(row => <RequestCard key={row.key} row={row} filters={filters}
      booking={requestFormBooking(row.reservation, Boolean(row.reservation.submissionKey), now, policy)}
      replacements={replacements} />)}
  </div>
}

function RequestCard({ row, filters, booking, replacements }: {
  row: RequestRow; filters: ReservationFilters
  booking: ReturnType<typeof requestFormBooking>; replacements: Awaited<ReturnType<typeof loadReplacementFacilities>>
}) {
  const { reservation, original } = row
  const facilityNames = [...new Set(reservation.items.map(item => item.facility.name))]
  const pax = original ? original.pax : reservation.guestCount
  const RequestIcon = row.status === 'approved' ? CircleCheck : row.status === 'pending' ? Clock : CircleX
  const bookingStatus = reservationStatusLabel(reservation.reservationStatus)
  const BookingIcon = reservation.reservationStatus === 'pending' ? Clock :
    reservation.reservationStatus === 'confirmed' ? CircleCheck : undefined
  const titleId = row.key + '-title'
  const pending = row.status === 'pending'
  const request = { id: row.id.toString(), revision: row.revision.toString() }
  const items = pending && row.type === 'change' && !booking.dateOnly && !booking.confirmed ? replacementOptions(reservation.items, replacements) : []
  const bookedItem = reservation.items.find(item => item.id === row.replacedItemId)
  if (pending && !booking.dateOnly && !booking.confirmed && bookedItem && row.requestedFacilityId && row.requestedFacility) {
    // Keep the saved selection visible even if it is no longer offered for new requests.
    const id = bookedItem.id.toString()
    const replacement = { id: row.requestedFacilityId.toString(), name: row.requestedFacility.name }
    const item = items.find(option => option.id === id)
    if (!item) items.push({ id, name: bookedItem.facility.name, options: [replacement] })
    else if (!item.options.some(option => option.id === replacement.id)) item.options.push(replacement)
  }

  return <article className="customer-panel reservation-request-card" id={row.key} aria-labelledby={titleId}>
    <header className="reservation-request-heading">
      <span className="reservation-request-icon"><CalendarDays size={19} aria-hidden="true" /></span>
      <div className="reservation-request-title">
        <h2 id={titleId}>{requestLabels[row.type]} Request</h2>
        <p className="reservation-request-meta">
          <strong>{reservation.referenceCode}</strong>
          <time dateTime={row.createdAt.toISOString()}>Submitted {dateText(row.createdAt)}</time>
          {row.reviewedAt && <time dateTime={row.reviewedAt.toISOString()}>Reviewed {dateText(row.reviewedAt)}</time>}
        </p>
      </div>
      <div className="reservation-request-statuses">
        <StatusBadge status={requestStatusLabel(row.status)} prefix="Request: " icon={RequestIcon} />
        <span className="reservation-request-booking-status"><StatusBadge status={bookingStatus} prefix="Booking: " icon={BookingIcon} /></span>
      </div>
    </header>
    <div className="reservation-request-facility">
      <span><House size={17} aria-hidden="true" /><strong>{facilityNames.join(', ') || 'Facility unavailable'}</strong></span>
      {pax !== null && <span className="reservation-request-pax"><Users size={15} aria-hidden="true" />{pax} Pax</span>}
    </div>
    <RequestComparison row={row} />
    <footer className="reservation-request-footer">
      {row.requestReason && <div className="reservation-request-reason">
        <MessageSquareText size={16} aria-hidden="true" />
        <div><strong>Reason for request</strong><p>{row.requestReason}</p></div>
      </div>}
      <div className="reservation-request-actions">
        <ReservationRequestForm booking={booking} kind={row.type} items={items} available={pending} edit={{
          ...request,
          date: row.requestedStartAt ? manilaDate(row.requestedStartAt) : undefined,
          pax: row.requestedGuestCount ?? undefined,
          item: row.replacedItemId?.toString(),
          replacement: row.requestedFacilityId?.toString(),
          hours: row.hours ? String(Number(row.hours)) : undefined,
          reason: row.requestReason ?? undefined,
        }} />
        <WithdrawRequest booking={booking} kind={row.type} request={request} available={pending} />
        <DetailLink filters={filters} id={reservation.id} reference={reservation.referenceCode} label="View Reservation" />
      </div>
    </footer>
  </article>
}

function RequestConnector() {
  return <div className="reservation-request-connector" aria-hidden="true">
    <span className="reservation-request-arrow"><ArrowRight size={16} /></span>
  </div>
}

function RequestComparison({ row }: { row: RequestRow }) {
  if (row.type === 'cancellation') {
    return <p className="reservation-request-cancellation"><CalendarX size={17} aria-hidden="true" />Requested cancellation</p>
  }
  if (row.previousEndAt && row.requestedEndAt) {
    const previous = row.previousEndAt
    const requested = row.requestedEndAt
    return <div className="reservation-request-comparison">
      <section className="reservation-request-period">
        <h3>{row.status === 'pending' ? 'Current check-out' : 'Original check-out'}</h3>
        <strong>{dateText(previous)}</strong><small>{timeText(previous)}</small>
      </section>
      <RequestConnector />
      <section className="reservation-request-period reservation-request-proposal">
        <h3>Requested check-out</h3>
        <strong data-changed={dateText(previous) !== dateText(requested)}>{dateText(requested)}</strong>
        <small data-changed={timeText(previous) !== timeText(requested)}>{timeText(requested)}</small>
        {row.hours && <p>+{row.hours} {row.hours === '1' ? 'hour' : 'hours'}</p>}
      </section>
    </div>
  }

  const { original, requestedStartAt, requestedEndAt } = row
  const start = requestedStartAt ?? original?.start
  const end = requestedEndAt ?? original?.end
  const arrival = start && { date: dateText(start), time: timeText(start) }
  const departure = end && { date: dateText(end), time: timeText(end) }
  const startDateChanged = !!original && !!arrival && arrival.date !== dateText(original.start)
  const endDateChanged = !!original && !!departure && departure.date !== dateText(original.end)
  const startTimeChanged = !!original && !!arrival && arrival.time !== timeText(original.start)
  const endTimeChanged = !!original && !!departure && departure.time !== timeText(original.end)
  const dateChanged = startDateChanged || endDateChanged
  const timeChanged = startTimeChanged || endTimeChanged
  const sameDay = arrival?.date === departure?.date
  const onlyEndpoint = arrival ?? departure
  const facility = row.requestedFacility
  const guests = row.requestedGuestCount

  return <>
    {(requestedStartAt || requestedEndAt) && <div className="reservation-request-comparison">
      <section className="reservation-request-period">
        <h3>Original reservation</h3>
        {original ? <VisitPeriod start={original.start} end={original.end} /> : <p>Original schedule unavailable</p>}
      </section>
      <RequestConnector />
      <section className="reservation-request-period reservation-request-proposal">
        {(dateChanged || timeChanged) && <span className="reservation-request-change">
          {dateChanged && timeChanged ? 'Date and time changed' : dateChanged ? 'Date changed' : 'Time changed'}
        </span>}
        <h3>Requested schedule</h3>
        {arrival && departure ? <>
          <strong><span data-changed={startDateChanged || (sameDay && endDateChanged)}>{arrival.date}</span>
            {!sameDay && <> – <span data-changed={endDateChanged}>{departure.date}</span></>}</strong>
          <div className="reservation-request-times">
            <small><span data-changed={startTimeChanged}>{arrival.time}</span> – <span data-changed={endTimeChanged}>{departure.time}</span></small>
            {dateChanged && !timeChanged && <span>· same time</span>}
          </div>
        </> : onlyEndpoint && <p>{arrival ? 'Arrival' : 'Departure'} · {onlyEndpoint.date} · {onlyEndpoint.time}</p>}
      </section>
    </div>}
    {(facility || guests !== null) && <section className="reservation-request-period reservation-request-proposal reservation-request-fields">
      <h3>Requested changes</h3>
      {facility && <p>Replacement facility <strong>{facility.name}</strong></p>}
      {guests !== null && <p>Guest count <strong>{guests} Pax</strong></p>}
    </section>}
  </>
}

export function ReservationRequestSkeleton() {
  return <div className="reservation-request-list" role="status" aria-label="Loading reservation requests">
    {[1, 2, 3].map(index => <div className="customer-panel reservation-request-card" key={index} aria-hidden="true">
      <div className="reservation-request-heading">
        <Skeleton className="reservation-request-icon" />
        <div className="reservation-request-title">
          <Skeleton className="h-4 w-32 max-w-full" />
          <Skeleton className="h-3 w-60 max-w-full" />
        </div>
        <div className="reservation-request-statuses">
          <Skeleton className="h-6 w-32 rounded-full" /><Skeleton className="h-6 w-28 rounded-full" />
        </div>
      </div>
      <Skeleton className="h-5 w-52 max-w-full" />
      <div className="reservation-request-comparison">
        <Skeleton className="h-22" /><div className="reservation-request-connector"><Skeleton className="reservation-request-arrow" /></div><Skeleton className="h-22" />
      </div>
      <div className="reservation-request-footer"><Skeleton className="h-4 w-36 max-w-full" /><Skeleton className="ml-auto h-11 w-36" /></div>
    </div>)}
  </div>
}

export function ReservationPagination({ page, pages, filters }: { page: number; pages: number; filters: ReservationFilters }) {
  if (pages <= 1) return null
  return <nav className="reservation-pagination" aria-label="Reservation results pages">
    {page > 1 && <Link className="customer-button" href={reservationHref({ ...filters, page: page - 1 })}><ChevronLeft size={16} />Previous</Link>}
    <span>Page {page} of {pages}</span>
    {page < pages && <Link className="customer-button" href={reservationHref({ ...filters, page: page + 1 })}>Next<ChevronRight size={16} /></Link>}
  </nav>
}
