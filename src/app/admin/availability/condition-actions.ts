'use server'

import { revalidateBookings } from '@/lib/customer/booking-revalidation'
import { customerDb } from '@/lib/customer/db'
import { lockFacilityConditions } from '@/lib/customer/facility-availability'
import { facilityId } from '@/lib/customer/facility-options'
import { validDate } from '@/lib/admin/report-filters'
import { requireWorkspace } from '@/lib/admin/staff-auth'

type Result = { error?: string; saved?: string }

export async function saveCondition(id: string | undefined, _previous: Result, form: FormData): Promise<Result> {
  const actor = await requireWorkspace('facilities.edit')
  const scope = form.get('facility')
  const target = id ? facilityId(id) : undefined
  const selected = facilityId(scope)
  const from = form.get('from')
  const to = form.get('to')
  const advisory = String(form.get('advisory') ?? '').trim()
  const remove = form.get('intent') === 'remove'
  if ((id && !target) || (remove && !target)) return { error: 'Choose a valid condition.' }
  if (!(validDate(from) && validDate(to) && to >= from && (scope === 'resort' || selected) &&
      advisory.length > 0 && advisory.length <= 500 && !advisory.includes('\0')) && !remove) {
    return { error: 'Choose a facility or the entire resort, enter valid dates, and provide an advisory of up to 500 characters.' }
  }
  try {
    await customerDb().$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 FROM (SELECT public.angeland_require_permission(${BigInt(actor.id)}, 'facilities.edit')) AS authorized`
      await lockFacilityConditions(tx, true)
      const existing = target === undefined ? null : await tx.facilityCondition.findUnique({ where: { id: target }, select: { id: true } })
      if (target !== undefined && !existing) throw new Error('Condition unavailable')
      let conditionId: bigint
      if (remove && existing) {
        await tx.facilityCondition.delete({ where: { id: existing.id } })
        conditionId = existing.id
      } else {
        const values = { facilityId: selected ?? null, startsOn: new Date(from + 'T00:00:00Z'),
          endsOn: new Date(to + 'T00:00:00Z'), advisory, restrictBooking: form.get('restricted') === 'on' }
        const condition = existing ? await tx.facilityCondition.update({ where: { id: existing.id }, data: values })
          : await tx.facilityCondition.create({ data: values })
        conditionId = condition.id
      }
      await tx.auditLog.create({ data: { userId: BigInt(actor.id), action: remove ? 'facility_condition_removed' : 'facility_condition_saved',
        entityName: 'tblfacility_conditions', recordId: String(conditionId) } })
    })
  } catch {
    return { error: 'This condition could not be saved. Refresh the list and try again.' }
  }
  revalidateBookings()
  return { saved: remove ? 'Condition removed.' : 'Condition saved.' }
}
