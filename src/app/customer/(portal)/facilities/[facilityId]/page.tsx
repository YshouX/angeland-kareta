import type { Metadata } from 'next'
import { websitePageTitle } from '@/lib/public-website'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Check, ChevronLeft, Users } from 'lucide-react'
import { FacilityGallery } from '@/components/customer/facility-gallery'
import { FacilityRates } from '@/components/customer/facility-rates'
import { catalogHref, facilityCapacityLabel, facilityCategories, visitTypes } from '@/lib/customer/facility-options'
import { loadFacility } from '@/lib/customer/facilities'
import { requireCustomer } from '@/lib/customer/identity'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Facility Details') }
}

function Benefits({ title, details }: { title: string; details: string[] }) {
  const items = details.map(value => value.trim()).filter(Boolean)
  return <section>
    <h3 className="text-lg font-bold text-[#0d402a] min-[1120px]:text-[20px]">{title}</h3>
    {items.length ? <ul className="mt-1 space-y-1.5 text-sm">{items.map((item, index) =>
      <li key={index} className="flex gap-2 break-words"><Check size={15} className="mt-0.5 shrink-0 text-forest" aria-hidden />{item}</li>,
    )}</ul> : <p className="mt-1 text-sm text-muted">Details have not been published.</p>}
  </section>
}

export default async function FacilityDetailsPage({ params }: {
  params: Promise<{ facilityId: string }>
}) {
  await requireCustomer()
  const { facilityId } = await params
  const facility = await loadFacility(facilityId)
  if (!facility) notFound()
  const category = facilityCategories[facility.category]

  return <div className="pb-2">
    <p className="mt-2 text-xs text-muted break-words sm:text-[13px]">Facilities / {category} / {facility.name}</p>
    <Link href={catalogHref(facility.category)} className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-forest hover:underline">
      <ChevronLeft size={16} aria-hidden />Back to Facilities
    </Link>
    <div className="customer-facility-detail grid items-start gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] xl:gap-5">
      <article className="customer-panel p-3 sm:p-4">
        <FacilityGallery name={facility.name} photos={facility.photos} />
        <div className="px-1 pt-3 sm:px-1.5">
          <h2 className="!text-[23px] break-words sm:!text-[30px]">{facility.name}</h2>
          <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
            <span className="flex items-center gap-2"><Users size={17} className="text-forest" aria-hidden />
              {facilityCapacityLabel(facility.minimumCapacity, facility.capacity)}
            </span>
            <span>{category}{facility.rates.length > 0 && ' · ' + facility.rates.map(rate => visitTypes[rate.type].label).join(' / ')}</span>
          </div>
          {facility.description?.trim() && <p className="mt-3 whitespace-pre-line break-words">{facility.description}</p>}
          <div className="mt-3 grid gap-4 border-t border-[#e5e9de] py-3 sm:grid-cols-2">
            <Benefits title="Facility Inclusions" details={facility.inclusions} />
            <Benefits title="Resort Access" details={facility.resortAccess} />
          </div>
          <p className="mt-1 border-t border-[#e5e9de] py-3 text-sm text-muted">Entrance fees and other charges are separate from facility rates.</p>
        </div>
      </article>
      <FacilityRates facility={facility} />
    </div>
  </div>
}
