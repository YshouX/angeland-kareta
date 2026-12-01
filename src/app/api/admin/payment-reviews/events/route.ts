import { canUse, getWorkspaceActor } from '@/lib/admin/staff-auth'
import { databaseEventStream } from '@/lib/database-events'

export async function GET(request: Request) {
  const actor = await getWorkspaceActor()
  if (!actor) return new Response(null, { status: 401 })
  if ((!actor.administrator && actor.temporary) || !canUse(actor, 'payments.view')) return new Response(null, { status: 403 })
  return databaseEventStream(request, 'angeland_customer_booking', 'booking-updated', 300_000, { announceReady: true })
}
