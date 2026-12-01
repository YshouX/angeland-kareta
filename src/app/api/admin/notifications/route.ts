import { facilityId } from '@/lib/customer/facility-options'
import { loadAdminNotifications, notificationActor } from '@/lib/admin/notifications'

export async function GET(request: Request) {
  const actor = await notificationActor()
  if (!actor) return new Response(null, { status: 401 })
  const params = new URL(request.url).searchParams
  const feed = await loadAdminNotifications(actor, params.get('filter') === 'unread', facilityId(params.get('before')) ?? null)
  return Response.json(feed, { headers: { 'Cache-Control': 'private, no-store' } })
}
