import { canUse, getWorkspaceActor } from '@/lib/admin/staff-auth'
import { databaseEventStream } from '@/lib/database-events'

export async function GET(request: Request) {
  const actor = await getWorkspaceActor()
  if (!actor) return new Response(null, { status: 401 })
  if ((!actor.administrator && actor.temporary) || !canUse(actor, 'reservations.view')) return new Response(null, { status: 403 })
  return databaseEventStream(request, 'angeland_analytics', 'analytics-updated', 300_000, {
    announceReady: true, additional: [{ channel: 'angeland_website', event: 'published' },
      { channel: 'angeland_facility_availability', event: 'analytics-updated' }],
  })
}
