'use client'

import { markCustomerNotificationsRead } from '@/app/customer/notification-actions'
import { NotificationsPanel } from '@/components/shared/notifications-panel'
import type { PanelNotification } from '@/lib/shared/notification-panel'

const toItem = (item: PanelNotification) => item

export function ReservationNotifications() {
  return <NotificationsPanel access="customer" role="customer" endpoint="/api/customer/reservations/updates" event="booking-updated"
    stream="/api/customer/reservations/events?notifications=1" markRead={markCustomerNotificationsRead} toItem={toItem} />
}
