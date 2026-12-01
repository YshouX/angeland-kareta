import { requireAdministrator } from '@/lib/admin/auth'
import { databaseEventStream } from '@/lib/database-events'

export async function GET(request: Request) {
  await requireAdministrator()
  return databaseEventStream(request, 'angeland_staff', 'staff-updated', 300_000)
}
