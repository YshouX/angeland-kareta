'use client'

import { usePathname } from 'next/navigation'
import { LiveRefresh } from '@/components/shared/live-refresh'

export function CustomerBookingUpdates() {
  const path = usePathname()
  if (path !== '/customer' && path !== '/customer/payments' && path !== '/customer/reservations' &&
      !path.startsWith('/customer/reservations/')) return null
  return <LiveRefresh url="/api/customer/reservations/events" event="booking-updated" reservations />
}
