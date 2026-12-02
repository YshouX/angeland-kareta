import { getCustomerIdentity } from '@/lib/customer/identity'
import { databaseEventStream } from '@/lib/database-events'

export const maxDuration = 60

export async function GET(request: Request) {
  const identity = await getCustomerIdentity()
  if (!identity?.customerId) return new Response(null, { status: 401 })
  const owner = identity.customerId
  const notifications = new URL(request.url).searchParams.get('notifications') === '1'
  return databaseEventStream(request, 'angeland_customer_booking', 'booking-updated', 50_000, {
    announceReady: true,
    acceptPayload: payload => payload === owner || (notifications && payload === 'read:' + owner),
  })
}
