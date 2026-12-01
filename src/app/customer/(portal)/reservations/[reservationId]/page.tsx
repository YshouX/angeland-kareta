import type { Metadata } from 'next'
import { websitePageTitle } from '@/lib/public-website'
import { notFound } from 'next/navigation'
import { ReservationDetails } from '@/components/customer/reservation-details'
import type { SearchParams } from '@/lib/admin/report-filters'
import { facilityId } from '@/lib/customer/facility-options'
import { requireCustomer } from '@/lib/customer/identity'
import { readReservationFilters } from '@/lib/customer/reservation-options'
import { loadReservation } from '@/lib/customer/reservations'
import '../reservations.css'
import './reservation-details.css'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Reservation Details') }
}

export default async function ReservationPage({ params, searchParams }: {
  params: Promise<{ reservationId: string }>
  searchParams: Promise<SearchParams>
}) {
  const [{ reservationId }, query, customer] = await Promise.all([params, searchParams, requireCustomer()])
  const id = facilityId(reservationId)
  if (!id) notFound()
  const details = await loadReservation(BigInt(customer.customerId), BigInt(customer.userId), id)
  if (!details) notFound()
  return <>
    {query.submitted === '1' && details.row.reservationStatus === 'pending' && <p role="status"
      className="customer-panel mb-3 p-3 text-sm text-forest"><strong>Reservation {details.row.referenceCode} submitted.</strong> The resort will review your reservation. Check Payment Details to see if you still need to pay or if the resort is checking your payment.</p>}
    <ReservationDetails details={details} filters={readReservationFilters(query)} />
  </>
}
