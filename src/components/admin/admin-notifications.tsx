'use client'

import { useContext } from 'react'
import { markNotificationsRead } from '@/app/admin/notification-actions'
import { NotificationsPanel } from '@/components/shared/notifications-panel'
import type { NotificationItem, NotificationKind } from '@/lib/admin/notification-feed'
import type { NotificationTone, PanelNotification } from '@/lib/shared/notification-panel'
import { AdminNavigationGuard } from './navigation-guard'

const events = {
  booking: ['New reservation', 'green', 'Awaiting approval'],
  change: ['Change request', 'amber', 'Awaiting approval'],
  extension: ['Extension request', 'amber', 'Awaiting approval'],
  cancellation: ['Cancellation request', 'red', 'Awaiting approval'],
  payment: ['Payment submitted', 'green', 'Awaiting verification'],
  cash: ['Cash payment requested', 'green', 'Awaiting payment'],
  proof: ['Payment proof uploaded', 'green', 'Awaiting verification'],
  balance: ['Outstanding payment', 'amber'],
} as const satisfies Record<NotificationKind, readonly [string, NotificationTone, string?]>

function toItem(item: NotificationItem): PanelNotification {
  const [title, tone, pendingLabel] = events[item.kind]
  const description = [item.customer, item.reference, item.reservationReference === item.reference ? '' : item.reservationReference].filter(Boolean).join(' · ')
  const status = item.verified ? { label: 'Verified', tone: 'green' as const } :
    item.pending ? pendingLabel ? { label: pendingLabel, tone: 'amber' as const } : undefined : { label: 'Reviewed', tone: 'muted' as const }
  return {
    id: item.id, kind: item.verified ? 'confirmed' : item.kind, title: item.verified ? 'Payment verified' : title,
    tone: item.pending || item.verified ? tone : 'muted', description, status,
    createdAt: item.createdAt, unread: item.unread, href: item.href,
  }
}

export function AdminNotifications({ access }: { access: string }) {
  const guard = useContext(AdminNavigationGuard)
  return <NotificationsPanel access={access} role="admin" endpoint="/api/admin/notifications" event="notifications-updated"
    stream="/api/admin/notifications/events" markRead={markNotificationsRead} toItem={toItem}
    beforeNavigate={href => guard?.current?.(href)} />
}
