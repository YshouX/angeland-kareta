import type { Metadata } from 'next'
import { websitePageTitle } from '@/lib/public-website'
import { canUse, requireWorkspace } from '@/lib/admin/staff-auth'
import { listAdminFacilities } from '@/lib/admin/facility-management'
import { FacilityList } from './facility-list'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Facilities') }
}

export default async function FacilitiesPage() {
  const actor = await requireWorkspace('facilities.view')
  return <FacilityList facilities={await listAdminFacilities()} canEdit={canUse(actor, 'facilities.edit')} />
}
