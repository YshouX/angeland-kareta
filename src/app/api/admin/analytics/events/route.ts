import { requireAdministrator } from '@/lib/admin/auth'
import { databaseEventStream } from '@/lib/database-events'

export async function GET(request: Request) {
  await requireAdministrator()
  return databaseEventStream(request, 'angeland_analytics', 'analytics-updated', 300_000)
}
