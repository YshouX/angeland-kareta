'use server'

import { redirect } from 'next/navigation'
import { requireWorkspace } from '@/lib/admin/staff-auth'
import { facilityId } from '@/lib/customer/facility-options'
import { FacilityInputError, readFacilityInput } from '@/lib/admin/facility-fields'
import { saveFacility } from '@/lib/admin/facility-management'
import { revalidateFacilities } from '@/lib/admin/revalidate-facilities'

export async function saveFacilityDetails(ref: string, revision: string, _state: string, form: FormData) {
  const admin = await requireWorkspace('facilities.edit')
  const id = facilityId(ref)
  if (!id && (ref !== 'new' || !/^[a-f\d-]{36}$/.test(revision))) return 'Facility unavailable.'
  if (!revision || revision.length > 100) return 'Reload the page before saving.'
  let saved
  try {
    saved = await saveFacility(BigInt(admin.id), id, revision, readFacilityInput(form))
  } catch (error) {
    if (error instanceof FacilityInputError) return error.message
    console.error('Facility save failed', error instanceof Error ? error.name : '')
    return 'The facility could not be saved. Try again.'
  }
  revalidateFacilities(saved)
  redirect('/admin/facilities/' + saved + '?saved=1')
}
