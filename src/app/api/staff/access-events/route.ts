import { getStaff } from '@/lib/admin/staff-auth'
import { databaseEventStream } from '@/lib/database-events'

export async function GET(request: Request) {
  const staff = await getStaff()
  if (!staff || staff.temporary) return new Response(null, { status: 401 })
  return databaseEventStream(request, 'angeland_staff_access', 'staff-updated', 300_000)
}
