'use client'

import { useContext, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Bell, CalendarClock, CalendarPlus, CalendarRange, CalendarX, CheckCheck, CircleAlert, CircleCheck, Inbox, Receipt, Wallet } from 'lucide-react'
import { Popover } from 'radix-ui'
import { markNotificationsRead } from '@/app/admin/notification-actions'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import type { NotificationFeed, NotificationItem, NotificationKind } from '@/lib/admin/notification-feed'
import { dateOffset, manilaDate } from '@/lib/admin/report-filters'
import { AdminNavigationGuard } from './navigation-guard'
import './admin-notifications.css'

const events = {
  booking: [CalendarPlus, 'New reservation', 'green', 'Awaiting approval'],
  change: [CalendarClock, 'Change request', 'amber'],
  extension: [CalendarRange, 'Extension request', 'amber'],
  cancellation: [CalendarX, 'Cancellation request', 'red'],
  payment: [Wallet, 'Payment submitted', 'green', 'Awaiting verification'],
  cash: [Wallet, 'Cash payment requested', 'green', 'Awaiting payment'],
  proof: [Receipt, 'Payment proof uploaded', 'green', 'Awaiting verification'],
  balance: [CircleAlert, 'Outstanding payment', 'amber'],
} as const satisfies Record<NotificationKind, readonly [typeof Bell, string, string, string?]>

const recentTime = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
const exactTime = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' })
const sheetQuery = '(width < 48rem)'

function subscribeToSheet(notify: () => void) {
  const media = window.matchMedia(sheetQuery)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

function relativeTime(date: Date, now: number, group: 'Today' | 'Yesterday' | 'Earlier') {
  if (group === 'Yesterday') return group
  const minutes = Math.max(0, Math.floor((now - date.getTime()) / 60_000))
  if (group === 'Today') {
    if (minutes === 0) return 'Just now'
    if (minutes < 60) return recentTime.format(-minutes, 'minute')
    return recentTime.format(-Math.floor(minutes / 60), 'hour')
  }
  const days = Math.round((Date.parse(manilaDate(new Date(now))) - Date.parse(manilaDate(date))) / 86_400_000)
  return recentTime.format(-days, 'day')
}

function NotificationGroups({ items, now, select }: { items: NotificationItem[]; now: number; select: (item: NotificationItem) => void }) {
  const today = manilaDate(new Date(now))
  const yesterday = dateOffset(today, -1)
  const groups = { Today: [], Yesterday: [], Earlier: [] } as Record<'Today' | 'Yesterday' | 'Earlier', NotificationItem[]>
  for (const item of items) {
    const day = manilaDate(new Date(item.createdAt))
    groups[day >= today ? 'Today' : day === yesterday ? 'Yesterday' : 'Earlier'].push(item)
  }

  return (Object.keys(groups) as (keyof typeof groups)[]).map(group => groups[group].length > 0 &&
    <section className="admin-notification-group" key={group}>
      <h3>{group}</h3>
      <ul className="admin-notification-list">{groups[group].map(item => {
        const [Icon, title, tone, pendingLabel] = item.verified ? [CircleCheck, 'Payment verified', 'green'] : events[item.kind]
        const status = item.pending ? pendingLabel : item.verified ? null : 'Reviewed'
        const date = new Date(item.createdAt)
        return <li key={item.id}>
          <Link href={item.href} prefetch={false} data-unread={item.unread} data-tone={item.pending || item.verified ? tone : 'muted'}
            onNavigate={event => { event.preventDefault(); select(item) }}>
            <span className="admin-notification-icon"><Icon size={20} aria-hidden="true" /></span>
            <span className="admin-notification-subject">
              <strong>{title}</strong>
              {status && <span className="admin-notification-status" data-pending={item.pending}>{status}</span>}
            </span>
            <span className="admin-notification-meta">{item.customer} · {item.reference}
              {item.reservationReference !== item.reference && <> · {item.reservationReference}</>}
            </span>
            <time dateTime={date.toISOString()} title={exactTime.format(date)}>{relativeTime(date, now, group)}</time>
            {item.unread && <span className="admin-notification-dot"><span className="sr-only">Unread</span></span>}
          </Link>
        </li>
      })}</ul>
    </section>)
}

type LoadedFeed = { access: string; query: string; feed?: NotificationFeed }

export function AdminNotifications({ access }: { access: string }) {
  const router = useRouter()
  const navigationGuard = useContext(AdminNavigationGuard)
  const titleId = useId()
  const countId = useId()
  const mobile = useSyncExternalStore(subscribeToSheet, () => window.matchMedia(sheetQuery).matches, () => false)
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const [pages, setPages] = useState<string[]>([])
  const [loaded, setLoaded] = useState<LoadedFeed>()
  const [revision, refresh] = useState(0)
  const [pulse, setPulse] = useState(0)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [now, setNow] = useState(Date.now)
  const latest = useRef<{ access: string; id: string | null; unread: number }>(null)
  const actionRunning = useRef(false)
  const cursor = pages.at(-1)
  const query = new URLSearchParams({ filter, ...(cursor && { before: cursor }) }).toString()

  useEffect(() => {
    if (!access) return
    const source = new EventSource('/api/admin/notifications/events')
    let timer: ReturnType<typeof setTimeout> | undefined
    function invalidate() {
      if (timer) return
      timer = setTimeout(() => { timer = undefined; refresh(value => value + 1) }, 150)
    }
    source.addEventListener('ready', invalidate)
    source.addEventListener('notifications-updated', invalidate)
    window.addEventListener('online', invalidate)
    function visible() { if (!document.hidden) invalidate() }
    document.addEventListener('visibilitychange', visible)
    return () => {
      source.close()
      clearTimeout(timer)
      window.removeEventListener('online', invalidate)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [access])

  useEffect(() => {
    if (!access) return
    const controller = new AbortController()
    void fetch('/api/admin/notifications?' + query, { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Notifications unavailable')
        const feed: NotificationFeed = await response.json()
        if (controller.signal.aborted) return
        const previous = latest.current
        if (previous?.access === access && feed.latest && (feed.unread > previous.unread ||
          (feed.unread > 0 && (previous.id === null || BigInt(feed.latest) > BigInt(previous.id))))) {
          setPulse(value => value + 1)
        }
        latest.current = { access, id: feed.latest, unread: feed.unread }
        setNow(Date.now())
        setLoaded({ access, query, feed })
      }).catch(() => {
        if (!controller.signal.aborted) setLoaded({ access, query })
      })
    return () => controller.abort()
  }, [access, query, revision])

  useEffect(() => {
    if (!open) return
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [open])

  const current = loaded?.access === access ? loaded : undefined
  const feed = current?.query === query ? current.feed : undefined
  const unavailable = current?.query === query && !feed
  const unread = current?.feed?.unread ?? 0
  const count = unread > 99 ? '99+' : unread

  function show(next: boolean) {
    setOpen(next)
    if (next) { setNow(Date.now()); refresh(value => value + 1) }
  }

  async function mark(selection: { id: string } | { through: string }, destination?: string) {
    if (actionRunning.current) return
    actionRunning.current = true
    setPending(true)
    setMessage('')
    try {
      if (!await markNotificationsRead(selection)) {
        setMessage('This notification is no longer available.')
      } else if (destination) {
        setOpen(false)
        if (!navigationGuard?.current?.(destination)) router.push(destination)
      }
      refresh(value => value + 1)
    } catch {
      setMessage('Unable to update notifications. Try again.')
    } finally {
      actionRunning.current = false
      setPending(false)
    }
  }

  const bell = <button type="button" className="admin-icon-button admin-notification-trigger" aria-label="Notifications"
    data-unread={unread > 0}
    aria-describedby={unread ? countId : undefined}>
    <Bell key={pulse} size={22} aria-hidden="true" className={pulse ? 'admin-notification-bell-motion' : undefined} />
    {unread > 0 && <><span className="admin-notification-count" aria-hidden="true">{count}</span>
      <span className="sr-only" id={countId}>{unread} unread</span></>}
  </button>

  const panel = <>
    <header className="admin-notification-header">
      <div className="admin-notification-heading">
        <span className="admin-notification-icon"><Bell size={22} aria-hidden="true" /></span>
        {mobile ? <DialogTitle>Notifications</DialogTitle> : <h2 id={titleId}>Notifications</h2>}
        <span className="admin-notification-total" role="status">
          <span aria-hidden="true">{count}</span><span className="sr-only">{unread} unread notifications</span>
        </span>
      </div>
      <div className="admin-notification-controls">
        <div role="group" aria-label="Notification filter">
          {(['all', 'unread'] as const).map(value => <button key={value} type="button" aria-pressed={filter === value} onClick={() => {
            setFilter(value)
            setPages([])
          }}>{value === 'all' ? 'All' : 'Unread'}</button>)}
        </div>
        <button type="button" disabled={!unread || !current?.feed?.latest || pending} onClick={() => {
          if (current?.feed?.latest) void mark({ through: current.feed.latest })
        }}><CheckCheck size={18} aria-hidden="true" />{pending ? 'Marking as read…' : 'Mark all as read'}</button>
      </div>
    </header>
    {message && <p className="admin-notification-error" role="alert">{message}</p>}
    <div className="admin-notification-scroll">
      {!access ? <div className="admin-notification-empty"><Inbox aria-hidden="true" />No notifications for your assigned modules.</div> :
        unavailable ? <div className="admin-notification-empty"><p>Notifications are temporarily unavailable.</p>
          <Button variant="outline" onClick={() => refresh(value => value + 1)}>Retry</Button></div> :
        !feed ? <div className="admin-notification-loading" role="status" aria-label="Loading notifications">
          <Skeleton className="mb-3 h-4 w-16" />
          {[1, 2, 3].map(row => <div key={row}><Skeleton className="size-8" />
            <div className="grid gap-2"><Skeleton className="h-3.5 w-32 max-w-full" /><Skeleton className="h-3 w-full" /></div>
            <Skeleton className="h-3 w-14" />
          </div>)}
        </div> : <>
          {feed.items.length ? <NotificationGroups items={feed.items} now={now} select={item => void mark({ id: item.id }, item.href)} /> :
            <div className="admin-notification-empty"><Inbox aria-hidden="true" />{filter === 'unread' ? 'You’re all caught up.' : 'No notifications yet.'}</div>}
          {(pages.length > 0 || feed.next) && <nav aria-label="Notification pages" className="admin-notification-pages">
            {pages.length > 0 && <Button variant="ghost" onClick={() => setPages(previous => previous.slice(0, -1))}>Newer</Button>}
            {feed.next && <Button variant="ghost" onClick={() => setPages(previous => [...previous, feed.next!])}>Older</Button>}
          </nav>}
        </>}
    </div>
  </>

  if (mobile) return <Dialog open={open} onOpenChange={show}>
    <DialogTrigger asChild>{bell}</DialogTrigger>
    <DialogContent className="admin-floating admin-notification-panel admin-notification-sheet top-auto left-0 translate-x-0 translate-y-0"
      aria-describedby={undefined}>{panel}</DialogContent>
  </Dialog>
  return <Popover.Root open={open} onOpenChange={show}>
    <Popover.Trigger asChild>{bell}</Popover.Trigger>
    <Popover.Portal><Popover.Content align="end" sideOffset={10} collisionPadding={12}
      className="admin-floating admin-notification-panel" aria-labelledby={titleId}>{panel}</Popover.Content></Popover.Portal>
  </Popover.Root>
}
