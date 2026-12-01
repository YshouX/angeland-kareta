import { manilaDate, validDate } from '@/lib/admin/report-filters'
import { customerDb } from '@/lib/customer/db'
import { calendarAvailability } from '@/lib/customer/facility-availability'
import { facilityId, visitType } from '@/lib/customer/facility-options'
import { getCustomerIdentity } from '@/lib/customer/identity'

export async function GET(request: Request) {
  if (!(await getCustomerIdentity())?.customerId) return new Response(null, { status: 401 })
  const params = new URL(request.url).searchParams
  const id = facilityId(params.get('facility'))
  const type = visitType(params.get('visit'))
  const month = params.get('month')
  const from = params.get('arrival') ?? ''
  const to = params.get('departure') ?? ''
  const today = manilaDate()
  if (!id || !type || !validDate(month) || !month.endsWith('-01') || month < today.slice(0, 7) + '-01' ||
      (from && (!validDate(from) || from < today)) || (to && (!validDate(to) || !from || to < from))) {
    return new Response(null, { status: 400 })
  }
  const result = await customerDb().$transaction(tx => calendarAvailability(tx, id, type, month, { from, to }), { isolationLevel: 'RepeatableRead' })
  return Response.json(result, { headers: { 'Cache-Control': 'private, no-store' } })
}
