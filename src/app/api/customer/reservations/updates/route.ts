import { getCustomerIdentity } from '@/lib/customer/identity'
import { loadCustomerNotifications } from '@/lib/customer/notifications'

export async function GET(request: Request) {
  const identity = await getCustomerIdentity()
  if (!identity?.customerId) return new Response(null, { status: 401 })
  const params = new URL(request.url).searchParams
  const before = params.get('before')
  const owner = { customerId: identity.customerId, userId: identity.userId }
  const feed = await loadCustomerNotifications(owner, params.get('filter') === 'unread', before)
  return Response.json(feed, { headers: { 'Cache-Control': 'private, no-store' } })
}
