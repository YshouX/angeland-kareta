'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Bell } from 'lucide-react'
import { Popover } from 'radix-ui'
import { Skeleton } from '@/components/ui/skeleton'
import { dateTimeText } from '@/lib/customer/reservation-options'
import { StatusBadge } from './status-badge'

type Update = { id: string; href: string; label: string; reference?: string; reason: string | null; date: string }

export function ReservationNotifications() {
  const [open, setOpen] = useState(false)
  const [updates, setUpdates] = useState<Update[]>()
  const [error, setError] = useState(false)

  async function show(next: boolean) {
    setOpen(next)
    if (!next) return
    setError(false)
    setUpdates(undefined)
    try {
      const response = await fetch('/api/customer/reservations/updates', { cache: 'no-store' })
      if (!response.ok) throw new Error('Updates unavailable')
      const result: { updates: Update[] } = await response.json()
      setUpdates(result.updates)
    } catch {
      setError(true)
    }
  }

  return <Popover.Root open={open} onOpenChange={show}>
    <Popover.Trigger className="customer-bell" aria-label="Notifications"><Bell size={20} aria-hidden /></Popover.Trigger>
    <Popover.Portal>
      <Popover.Content align="end" sideOffset={10} className="customer-popover" aria-label="Notifications">
        <strong>Notifications</strong>
        {error ? <p className="mt-1 text-sm text-muted" role="status">Updates are unavailable. Open notifications again to retry.</p> :
          !updates ? <div className="mt-2 grid gap-2" role="status">
            <span className="sr-only">Loading updates…</span>
            <Skeleton className="h-6 w-40 max-w-full rounded-full" />
            <Skeleton className="h-4 w-24" />
          </div> :
            !updates.length ? <p className="mt-1 text-sm text-muted">No recent reservation or payment decisions.</p> :
              <ul className="mt-1 divide-y divide-line">
                {updates.map(item => <li key={item.id}>
                  <Link href={item.href} onClick={() => setOpen(false)} className="grid min-h-11 gap-1 py-2 text-sm">
                    <StatusBadge status={item.label} />
                    <span>{item.reference}</span>
                    {item.reason && <span className="break-words">{item.reason}</span>}
                    <time className="text-xs text-muted" dateTime={item.date}>{dateTimeText(new Date(item.date))}</time>
                  </Link>
                </li>)}
              </ul>}
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
}
