import { getCustomerIdentity } from '@/lib/customer/identity'
import { databaseEventStream } from '@/lib/database-events'

export async function GET(request: Request) {
  const identity = await getCustomerIdentity()
  if (!identity?.customerId) return new Response(null, { status: 401 })
  return databaseEventStream(request, 'angeland_customer_booking', 'booking-updated', 300_000, {
    announceReady: true, payload: identity.customerId,
  })
}
