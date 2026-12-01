import { Client } from 'pg'

type Channel = 'angeland_website' | 'angeland_audit' | 'angeland_staff' | 'angeland_staff_access' | 'angeland_analytics' | 'angeland_customer_booking' | 'angeland_facility_availability' | 'angeland_ops_notifications'
type Callback = (event: 'ready' | 'changed' | 'closed', channel?: Channel, payload?: string) => void
type StreamEvent = 'published' | 'activity' | 'staff-updated' | 'analytics-updated' | 'booking-updated' | 'availability-updated' | 'notifications-updated'
const subscribers = new Map<Callback, readonly Channel[]>()
let listener: Client | undefined
let listenerReady = false

export function subscribeDatabaseEvent(channels: readonly Channel[], emit: Callback) {
  subscribers.set(emit, channels)
  if (listenerReady) emit('ready')
  if (!listener) {
    const client = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 })
    listener = client
    const close = () => {
      if (listener !== client) return
      listener = undefined
      listenerReady = false
      for (const notify of subscribers.keys()) notify('closed')
      void client.end().catch(() => {})
    }
    client.on('error', close)
    client.on('end', close)
    client.on('notification', message => {
      for (const [notify, channels] of subscribers) {
        const channel = channels.find(channel => channel === message.channel)
        if (channel) notify('changed', channel, message.payload)
      }
    })
    void client.connect().then(() => client.query('LISTEN angeland_website; LISTEN angeland_audit; LISTEN angeland_staff; LISTEN angeland_staff_access; LISTEN angeland_analytics; LISTEN angeland_customer_booking; LISTEN angeland_facility_availability; LISTEN angeland_ops_notifications')).then(() => {
      if (listener !== client) return
      listenerReady = true
      for (const notify of subscribers.keys()) notify('ready')
    }).catch(close)
  }
  return () => {
    subscribers.delete(emit)
    if (!subscribers.size && listener) {
      const client = listener
      listener = undefined
      listenerReady = false
      void client.end().catch(() => {})
    }
  }
}

export function databaseEventStream(request: Request, channel: Channel, event: StreamEvent, lifetime?: number,
  options?: { announceReady?: boolean; payload?: string; acceptPayload?: (payload?: string) => boolean; additional?: readonly { channel: Channel; event: StreamEvent }[] }) {
  const additional = options?.additional ?? []
  const encoder = new TextEncoder()
  let stop: () => void = () => {}
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false
      const send = (message: string) => { if (!closed) controller.enqueue(encoder.encode(message)) }
      const unsubscribe = subscribeDatabaseEvent([channel, ...additional.map(source => source.channel)], (change, source, payload) => {
        if (change === 'changed') {
          if (options?.payload !== undefined && payload !== options.payload) return
          if (options?.acceptPayload && !options.acceptPayload(payload)) return
          send(`event: ${additional.find(record => record.channel === source)?.event ?? event}\ndata: changed\n\n`)
        } else if (change === 'ready') { if (options?.announceReady) send('event: ready\ndata: listening\n\n') }
        else stop()
      })
      const heartbeat = setInterval(() => send(': keepalive\n\n'), 25000)
      const expiry = lifetime ? setTimeout(() => stop(), lifetime) : undefined
      stop = () => {
        if (closed) return
        closed = true
        clearInterval(heartbeat)
        clearTimeout(expiry)
        unsubscribe()
        request.signal.removeEventListener('abort', stop)
        try { controller.close() } catch { /* The reader already canceled. */ }
      }
      request.signal.addEventListener('abort', stop, { once: true })
      if (request.signal.aborted) stop()
      else send('retry: 10000\n\n')
    },
    cancel() { stop() },
  })
  return new Response(stream, { headers: {
    'Content-Type': 'text/event-stream', 'Cache-Control': 'private, no-store, no-transform', 'X-Accel-Buffering': 'no',
  } })
}
