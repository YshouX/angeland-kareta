import { notificationActor, notificationTopics } from '@/lib/admin/notifications'
import { databaseEventStream } from '@/lib/database-events'

export const maxDuration = 60

export async function GET(request: Request) {
  const actor = await notificationActor()
  if (!actor) return new Response(null, { status: 401 })
  const topics = notificationTopics(actor)
  if (!topics.length) return new Response(null, { status: 204 })
  return databaseEventStream(request, 'angeland_ops_notifications', 'notifications-updated', 50_000, {
    announceReady: true,
    acceptPayload: payload => !!payload && (topics.includes(payload) || payload === 'user:' + actor.id),
  })
}
