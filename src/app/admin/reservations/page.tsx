import type { Metadata } from 'next'
import { websitePageTitle } from '@/lib/public-website'
import { Suspense } from 'react'
import Link from 'next/link'
import { LiveReservationWorkspace } from '@/components/admin/live-reservation-workspace'
import { bookingGrid, RequestDetailSkeleton, ReservationLoading } from '@/components/admin/reservation-skeleton'
import { canUse, requireWorkspace } from '@/lib/admin/staff-auth'
import { basisLabel, facilityLabel, rangeLabel, statuses, type SearchParams } from '@/lib/admin/report-filters'
import { loadReportFacilities } from '@/lib/admin/report-facilities'
import { loadAdminBooking, loadAdminBookings } from '@/lib/admin/reservation-booking'
import { facilityId } from '@/lib/customer/facility-options'
import { BookingCard, type BookingCardPermissions } from './booking-card'
import { bookingUrl, readBookingFilters, type BookingFilters } from './booking-filters'
import { BookingControls } from './booking-controls'
import { BookingTable } from './booking-table'
import { BookingDetailsDialog } from './booking-details-dialog'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Reservations') }
}

export default function AdminReservations({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <LiveReservationWorkspace current="/admin/reservations">
    <Suspense fallback={<ReservationLoading view="bookings" />}>
      <Bookings searchParams={searchParams} />
    </Suspense>
  </LiveReservationWorkspace>
}

async function Bookings({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const actor = await requireWorkspace('reservations.view')
  const query = await searchParams
  const filters = readBookingFilters(query)
  const customer = facilityId(filters.customer)
  const selected = facilityId(query.details)
  const scope = filters.dashboard
  const facilities = scope && scope.facility !== 'all' ? await loadReportFacilities('reservations.view') : []
  const { bookings, count, pages, page } = await loadAdminBookings(filters, facilities)
  const dashboardSummary = scope && [basisLabel(scope.basis), rangeLabel({ ...scope, preset: 'custom' }),
    scope.status === 'all' ? 'All statuses' : statuses[scope.status], facilityLabel(scope.facility, facilities)].join(' · ')
  const here = { ...filters, page }
  const saved = query.saved === 'confirmed' || query.saved === 'rejected' ? query.saved : undefined
  const permissions = { canDecide: canUse(actor, 'reservations.decide'), canReviewPayments: canUse(actor, 'payments.view') }
  const booking = selected ? bookings.find(item => item.row.id === selected) : undefined

  return <>
    <BookingControls filters={here} dashboardSummary={dashboardSummary} count={count} saved={saved} canCreate={canUse(actor, 'reservations.create')} list={<BookingTable bookings={bookings} filters={here} />} grid={
      <div className={bookingGrid}>
        {bookings.map(booking => <BookingCard key={String(booking.row.id)} booking={booking} filters={here} {...permissions} />)}
      </div>
    }>
      {pages > 1 && <nav aria-label="Booking pages" className="flex flex-wrap items-center gap-3 p-4 sm:p-6">
        {page > 1 && <Link className="admin-button min-h-11!" scroll={false} href={bookingUrl({ ...here, page: page - 1 })}>Previous</Link>}
        <span className="text-sm text-muted">Page {page} of {pages}</span>
        {page < pages && <Link className="admin-button min-h-11!" scroll={false} href={bookingUrl({ ...here, page: page + 1 })}>Next</Link>}
      </nav>}
    </BookingControls>
    {selected && <BookingDetailsDialog key={String(selected)} id={String(selected)} close={bookingUrl(here)}>
      <Suspense fallback={<RequestDetailSkeleton />}>
        {booking ? <BookingCard booking={booking} filters={here} {...permissions} details /> :
          <BookingDetails id={selected} customer={customer} filters={here} permissions={permissions} />}
      </Suspense>
    </BookingDetailsDialog>}
  </>
}

async function BookingDetails({ id, customer, filters, permissions }: {
  id: bigint; customer?: bigint; filters: BookingFilters; permissions: BookingCardPermissions
}) {
  const booking = await loadAdminBooking(id, customer)
  return booking ? <BookingCard booking={booking} filters={filters} {...permissions} details /> : <p role="status">This reservation could not be found.</p>
}
