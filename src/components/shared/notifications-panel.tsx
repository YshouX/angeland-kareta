'use client'

import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Bell, CalendarClock, CalendarPlus, CalendarRange, CalendarX, CheckCheck, CircleAlert, CircleCheck, Inbox, Receipt, Wallet, X } from 'lucide-react'
import { Popover } from 'radix-ui'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { dateOffset, manilaDate } from '@/lib/admin/report-filters'
import type { PanelFeed, PanelNotification, ReadNotifications } from '@/lib/shared/notification-panel'
import './notifications-panel.css'

const icons = {
  booking: CalendarPlus, change: CalendarClock, extension: CalendarRange, cancellation: CalendarX,
  payment: Wallet, cash: Wallet, proof: Receipt, balance: CircleAlert, confirmed: CircleCheck,
}
const recentTime = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
const exactTime = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' })
const sheetQuery = '(width < 48rem)'
type Group = 'Today' | 'Yesterday' | 'Earlier'

function subscribeToSheet(notify: () => void) {
  const media = window.matchMedia(sheetQuery)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

function relativeTime(date: Date, now: number, today: string, group: Group) {
  if (group === 'Yesterday') return group
  const minutes = Math.max(0, Math.floor((now - date.getTime()) / 60_000))
  if (group === 'Today') {
    if (!minutes) return 'Just now'
    return minutes < 60 ? recentTime.format(-minutes, 'minute') : recentTime.format(-Math.floor(minutes / 60), 'hour')
  }
  const days = Math.round((Date.parse(today) - Date.parse(manilaDate(date))) / 86_400_000)
  return recentTime.format(-days, 'day')
}

function NotificationGroups({ items, now, select }: { items: PanelNotification[]; now: number; select: (item: PanelNotification) => void }) {
  const today = manilaDate(new Date(now))
  const yesterday = dateOffset(today, -1)
  const groups: Record<Group, PanelNotification[]> = { Today: [], Yesterday: [], Earlier: [] }
  for (const item of items) {
    const day = manilaDate(new Date(item.createdAt))
    groups[day >= today ? 'Today' : day === yesterday ? 'Yesterday' : 'Earlier'].push(item)
  }

  return (Object.keys(groups) as Group[]).map(group => groups[group].length > 0 &&
    <section className="notification-group" key={group}>
      <h3>{group}</h3>
      <ul className="notification-list">{groups[group].map(item => {
        const Icon = icons[item.kind]
        const date = new Date(item.createdAt)
        const content = <>
          <span className="notification-icon"><Icon size={19} aria-hidden="true" /></span>
          <span className="notification-subject"><strong>{item.title}</strong>
            {item.status && <span className="notification-status" data-tone={item.status.tone}>{item.status.label}</span>}
          </span>
          <span className="notification-meta">{item.description}
            {item.detail && <span className="notification-detail">{item.detail}</span>}
          </span>
          <time dateTime={date.toISOString()} title={exactTime.format(date)}>{relativeTime(date, now, today, group)}</time>
          {item.unread && <span className="notification-dot"><span className="sr-only">Unread</span></span>}
        </>
        const state = { className: 'notification-row', 'data-unread': item.unread, 'data-tone': item.tone }
        return <li key={item.id}>{item.href ?
          <Link href={item.href} prefetch={false} {...state}
            onNavigate={event => { event.preventDefault(); select(item) }}>{content}</Link> :
          <button type="button" {...state} onClick={() => select(item)}>{content}</button>}</li>
      })}</ul>
    </section>)
}

type Loaded<T> = { access: string; query: string; feed?: PanelFeed<T>; error?: boolean }

export function NotificationsPanel<T>({ access, endpoint, stream, event, markRead, toItem, role, beforeNavigate }: {
  access: string; endpoint: string; stream: string; event: string; role: 'admin' | 'customer'
  markRead: (selection: ReadNotifications) => Promise<boolean>; toItem: (item: T) => PanelNotification
  beforeNavigate?: (href: string) => boolean | void
}) {
  const router = useRouter()
  const titleId = useId()
  const countId = useId()
  const mobile = useSyncExternalStore(subscribeToSheet, () => window.matchMedia(sheetQuery).matches, () => false)
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const [pages, setPages] = useState<string[]>([])
  const [loaded, setLoaded] = useState<Loaded<T>>()
  const [revision, refresh] = useState(0)
  const [pulse, setPulse] = useState(0)
  const [pending, setPending] = useState<'' | 'all' | 'item'>('')
  const [message, setMessage] = useState('')
  const [now, setNow] = useState(Date.now)
  const latest = useRef<{ access: string; unread: number }>(null)
  const actionRunning = useRef(false)
  const scroll = useRef<HTMLDivElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const cursor = pages.at(-1)
  const query = new URLSearchParams({ filter, ...(cursor && { before: cursor }) }).toString()

  useEffect(() => {
    if (!access) return
    const source = new EventSource(stream)
    let ready = false
    let timer: ReturnType<typeof setTimeout> | undefined
    function invalidate() {
      if (timer || document.hidden) return
      timer = setTimeout(() => { timer = undefined; refresh(value => value + 1) }, 150)
    }
    function connected() { ready = true; invalidate() }
    function disconnected() { ready = false }
    source.addEventListener('ready', connected)
    source.addEventListener('error', disconnected)
    source.addEventListener(event, invalidate)
    const fallback = setInterval(() => { if (!ready) invalidate() }, 30_000)
    window.addEventListener('online', invalidate)
    document.addEventListener('visibilitychange', invalidate)
    return () => {
      source.close()
      clearTimeout(timer)
      clearInterval(fallback)
      window.removeEventListener('online', invalidate)
      document.removeEventListener('visibilitychange', invalidate)
    }
  }, [access, event, stream])

  useEffect(() => {
    if (!access) return
    const controller = new AbortController()
    void fetch(endpoint + '?' + query, { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Notifications unavailable')
        const feed: PanelFeed<T> = await response.json()
        if (controller.signal.aborted) return
        if (latest.current?.access === access && feed.unread > latest.current.unread) setPulse(value => value + 1)
        latest.current = { access, unread: feed.unread }
        setNow(Date.now())
        setLoaded({ access, query, feed })
      }).catch(() => {
        if (!controller.signal.aborted) setLoaded(previous =>
          previous?.access === access ? { ...previous, error: true } : { access, query, error: true })
      })
    return () => controller.abort()
  }, [access, endpoint, query, revision])

  useEffect(() => {
    if (!open) return
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [open])

  const current = loaded?.access === access ? loaded : undefined
  const feed = current?.query === query ? current.feed : undefined
  const unread = current?.feed?.unread ?? 0
  const count = unread > 99 ? '99+' : unread

  function show(next: boolean) {
    setOpen(next)
    if (next) { setNow(Date.now()); refresh(value => value + 1) }
  }

  function chooseFilter(next: 'all' | 'unread') {
    if (next === filter) return
    setFilter(next)
    setPages([])
    scroll.current?.scrollTo(0, 0)
  }

  function navigate(destination: string) {
    setOpen(false)
    if (!beforeNavigate?.(destination)) router.push(destination)
  }

  async function mark(selection: ReadNotifications, destination?: string) {
    if (actionRunning.current) return
    actionRunning.current = true
    setPending('through' in selection ? 'all' : 'item')
    setMessage('')
    try {
      if (!await markRead(selection)) setMessage('This notification is no longer available.')
      else if (destination) navigate(destination)
      refresh(value => value + 1)
    } catch {
      setMessage('Unable to update notifications. Try again.')
    } finally {
      actionRunning.current = false
      setPending('')
    }
  }

  function select(item: PanelNotification) {
    if (item.unread) void mark({ id: item.id }, item.href)
    else if (item.href) navigate(item.href)
  }

  const bell = <button type="button"
    className={`notification-trigger ${role === 'admin' ? 'admin-icon-button admin-notification-trigger' : 'customer-bell'}`}
    aria-label="Notifications" aria-describedby={unread ? countId : undefined} data-unread={unread > 0}>
    <Bell key={pulse} size={21} aria-hidden="true" className={pulse ? 'notification-bell-motion' : undefined} />
    {unread > 0 && <><span className="notification-count" aria-hidden="true">{count}</span>
      <span className="sr-only" id={countId}>{unread} unread</span></>}
  </button>

  const panel = <>
    <header className="notification-header">
      <div className="notification-heading">
        <span className="notification-icon"><Bell size={20} aria-hidden="true" /></span>
        {mobile ? <DialogTitle>Notifications</DialogTitle> : <h2 id={titleId}>Notifications</h2>}
        <span className="notification-total" role="status">
          <span aria-hidden="true">{count}</span><span className="sr-only">{unread} unread notifications</span>
        </span>
        <button ref={closeButton} className="notification-close" type="button" aria-label="Close notifications" onClick={() => show(false)}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="notification-controls">
        <div role="group" aria-label="Notification filter">
          <button type="button" aria-pressed={filter === 'all'} onClick={() => chooseFilter('all')}>All</button>
          <button type="button" aria-pressed={filter === 'unread'} onClick={() => chooseFilter('unread')}>
            Unread{unread > 0 && <span aria-hidden="true"> · {count}</span>}
          </button>
        </div>
        <button type="button" disabled={!unread || !current?.feed?.latest || !!pending} onClick={() => {
          if (current?.feed?.latest) void mark({ through: current.feed.latest })
        }}><CheckCheck size={17} aria-hidden="true" />{pending === 'all' ? 'Marking as read…' : 'Mark all as read'}</button>
      </div>
    </header>
    {message && <p className="notification-error" role="alert">{message}</p>}
    <div ref={scroll} className="notification-scroll admin-notification-scroll">
      {current?.error && <div className="notification-empty" role="status">
        <CircleAlert aria-hidden="true" /><p>Notifications are temporarily unavailable.</p>
        <Button variant="outline" onClick={() => refresh(value => value + 1)}>Retry</Button>
      </div>}
      {!access ? <div className="notification-empty"><Inbox aria-hidden="true" />No notifications for your assigned modules.</div> :
        !feed ? !current?.error && <div className="notification-loading" role="status" aria-label="Loading notifications">
          <Skeleton className="mb-3 h-4 w-16" />
          {[1, 2, 3].map(row => <div key={row}><Skeleton className="size-9" />
            <div className="grid gap-2"><Skeleton className="h-3.5 w-32 max-w-full" /><Skeleton className="h-3 w-full" /></div>
            <Skeleton className="h-3 w-14" />
          </div>)}
        </div> : <>
          {feed.items.length ? <NotificationGroups items={feed.items.map(toItem)} now={now} select={select} /> :
            <div className="notification-empty">
              <span className="notification-icon">{filter === 'unread' ? <CircleCheck aria-hidden="true" /> : <Inbox aria-hidden="true" />}</span>
              {filter === 'unread' ? <><strong>You’re all caught up.</strong><p>No unread notifications.</p>
                <Button variant="ghost" onClick={() => chooseFilter('all')}>Show all notifications</Button></> :
                <strong>No notifications yet.</strong>}
            </div>}
          {(pages.length > 0 || feed.next) && <nav aria-label="Notification pages" className="notification-pages">
            {pages.length > 0 && <Button variant="ghost" onClick={() => {
              setPages(previous => previous.slice(0, -1)); scroll.current?.scrollTo(0, 0)
            }}>Newer</Button>}
            {feed.next && <Button variant="ghost" onClick={() => {
              setPages(previous => [...previous, feed.next!]); scroll.current?.scrollTo(0, 0)
            }}>Older</Button>}
          </nav>}
        </>}
    </div>
  </>

  const panelClass = role === 'admin' ? 'admin-floating admin-notification-panel notification-panel' : 'notification-panel'
  function focusClose(event: Event) {
    event.preventDefault()
    closeButton.current?.focus()
  }

  if (mobile) return <Dialog open={open} onOpenChange={show}>
    <DialogTrigger asChild>{bell}</DialogTrigger>
    <DialogContent className={`${panelClass} notification-sheet ${role === 'admin' ? 'admin-notification-sheet' : ''} top-auto left-0 translate-x-0 translate-y-0`}
      showCloseButton={false} aria-describedby={undefined} onOpenAutoFocus={focusClose}>{panel}</DialogContent>
  </Dialog>
  return <Popover.Root open={open} onOpenChange={show}>
    <Popover.Trigger asChild>{bell}</Popover.Trigger>
    <Popover.Portal><Popover.Content align="end" sideOffset={10} collisionPadding={12}
      className={panelClass} aria-labelledby={titleId} onOpenAutoFocus={focusClose}>
      {panel}<Popover.Arrow className="notification-arrow" />
    </Popover.Content></Popover.Portal>
  </Popover.Root>
}
