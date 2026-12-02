import type { Metadata } from 'next'
import { Suspense } from 'react'
import { websitePageTitle } from '@/lib/public-website'
import Link from 'next/link'
import { CheckCircle2 } from 'lucide-react'
import { manilaDate, type SearchParams } from '@/lib/admin/report-filters'
import { requireCustomer } from '@/lib/customer/identity'
import { emptyFilters, readReservationFilters, reservationHref, reservationTabs, type ReservationFilters, type ReservationTab } from '@/lib/customer/reservation-options'
import { loadReservationCounts, loadReservationList, loadReservationRequests } from '@/lib/customer/reservations'
import { ReservationFiltersBar } from '@/components/customer/reservation-filters'
import { EmptyReservations, ReservationList, ReservationPagination, ReservationRequests, ReservationRequestSkeleton } from '@/components/customer/reservation-list'
import './reservations.css'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Reservations') }
}

async function RequestResults({ customerId, userId, filters, saved, focused, total }: {
  customerId: bigint; userId: bigint; filters: ReservationFilters; saved: unknown; focused: unknown; total: number
}) {
  const requests = await loadReservationRequests(customerId, userId, filters.page, saved, focused)
  if (!requests.rows.length) return <EmptyReservations filters={filters} total={total} />
  return <>
    {requests.saved && <p className="reservation-confirmation" role="status">
      <CheckCircle2 size={20} aria-hidden="true" /><span><strong>Request submitted.</strong> The resort will review it. Your current reservation stays in effect.</span>
    </p>}
    <ReservationRequests rows={requests.rows} filters={filters} />
    <ReservationPagination page={requests.page} pages={requests.pages} filters={filters} />
  </>
}

export default async function ReservationsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, identity] = await Promise.all([searchParams, requireCustomer()])
  const filters = readReservationFilters(params)
  const customerId = BigInt(identity.customerId)
  const userId = BigInt(identity.userId)
  const [counts, reservations] = await Promise.all([
    loadReservationCounts(customerId, userId),
    filters.tab !== 'requests' ? loadReservationList(customerId, filters) : null,
  ])
  return <div className="reservation-module">
    <nav className="reservation-tabs" aria-label="Reservation views">
      {(Object.entries(reservationTabs) as [ReservationTab, string][]).map(([tab, label]) => <Link key={tab}
        href={reservationHref(tab === filters.tab ? filters : { ...emptyFilters, tab })} aria-current={tab === filters.tab ? 'page' : undefined}>
        {label}{tab === 'requests' && counts.pending > 0 && <span className="reservation-count" aria-label={counts.pending + ' pending'}>
          {counts.pending > 99 ? '99+' : counts.pending}
        </span>}
      </Link>)}
    </nav>
    <ReservationFiltersBar filters={filters} today={manilaDate()} />
    {filters.tab === 'requests' ? <Suspense fallback={<ReservationRequestSkeleton />}>
      <RequestResults customerId={customerId} userId={userId} filters={filters} saved={params.saved} focused={params.request} total={counts.total} />
    </Suspense> : reservations?.rows.length ? <>
      <ReservationList rows={reservations.rows} filters={filters} />
      <ReservationPagination page={reservations.page} pages={reservations.pages} filters={filters} />
    </> : <EmptyReservations filters={filters} total={counts.total} />}
  </div>
}
