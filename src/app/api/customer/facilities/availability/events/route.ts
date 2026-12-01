import { databaseEventStream } from '@/lib/database-events'
import { getCustomerIdentity } from '@/lib/customer/identity'

export async function GET(request: Request) {
  if (!(await getCustomerIdentity())?.customerId) return new Response(null, { status: 401 })
  return databaseEventStream(request, 'angeland_facility_availability', 'availability-updated', 300_000, { announceReady: true })
}
