import { databaseEventStream } from '@/lib/database-events'

export function GET(request: Request) {
  if (!process.env.DATABASE_URL) return new Response(null, { status: 204 })
  return databaseEventStream(request, 'angeland_website', 'published')
}
