import type { Metadata } from 'next'
import { websitePageTitle } from '@/lib/public-website'
import { FacilityCatalog } from '@/components/customer/facility-catalog'
import { loadFacilities } from '@/lib/customer/facilities'
import { requireCustomer } from '@/lib/customer/identity'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Facilities') }
}

export default async function FacilitiesPage() {
  await requireCustomer()
  return <FacilityCatalog facilities={await loadFacilities()} />
}
