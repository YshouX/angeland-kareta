import { requireAdministrator } from '@/lib/admin/auth'
import { databaseEventStream } from '@/lib/database-events'

export const maxDuration = 60

export async function GET(request: Request) {
  await requireAdministrator()
  return databaseEventStream(request, 'angeland_analytics', 'analytics-updated', 50_000, { announceReady: true })
}
