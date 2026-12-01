import { randomUUID } from 'node:crypto'
import type { Metadata } from 'next'
import { websitePageTitle } from '@/lib/public-website'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { ReservationBookingWizard } from '@/components/customer/reservation-booking-wizard'
import { manilaDate, type SearchParams } from '@/lib/admin/report-filters'
import { normalizePublicAddress, publicSettingsDefaults } from '@/lib/admin/settings-fields'
import { bookingSettings, initialBookingDate } from '@/lib/customer/booking'
import { facilityCapacityLabel, facilityId, visitType } from '@/lib/customer/facility-options'
import { loadFacility } from '@/lib/customer/facilities'
import { requireCustomer } from '@/lib/customer/identity'
import { walletSettings } from '@/lib/customer/payment-proof'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Book a Facility') }
}

export default async function BookFacilityPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireCustomer()
  const params = await searchParams
  const id = facilityId(params.facility)
  const [{ settings }, facility] = await Promise.all([
    bookingSettings(), id ? loadFacility(String(id)) : null,
  ])
  const selected = facility?.capacity && facility.rates.length ? facility : null
  const type = visitType(params.visit)
  return <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-3 pb-4">
    <Link href="/customer/facilities" className="inline-flex min-h-11 w-fit items-center gap-2 text-sm font-bold text-forest hover:underline">
      <ArrowLeft size={17} aria-hidden />Back to Facilities
    </Link>
    {selected ? <ReservationBookingWizard submissionKey={randomUUID()} today={manilaDate()}
      facility={{ id: selected.id, name: selected.name, types: selected.rates.map(rate => rate.type),
        capacity: facilityCapacityLabel(selected.minimumCapacity, selected.capacity),
        photo: selected.photos.find(photo => photo.isCover) ?? selected.photos[0] ?? null }}
      initialType={type} initialDate={initialBookingDate(params.date)} wallet={walletSettings()}
      resort={{ name: settings?.publicName || publicSettingsDefaults.publicName,
        address: normalizePublicAddress(settings?.publicAddress || publicSettingsDefaults.publicAddress),
        phone: settings?.contactPhone || publicSettingsDefaults.contactPhone }} /> :
      <section className="customer-panel p-4"><h2>Facility unavailable</h2><p className="text-sm text-muted">Choose an available facility from the Facilities page to start a reservation.</p></section>}
  </div>
}
