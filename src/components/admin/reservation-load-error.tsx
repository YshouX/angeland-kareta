'use client'

import { usePathname } from 'next/navigation'
import { ReservationPanel, ReservationWorkspace } from './reservation-workspace'

export default function ReservationLoadError({ retry }: { retry: () => void }) {
  const pathname = usePathname()
  const current = pathname === '/admin/availability' || pathname === '/admin/reservation-requests' ? pathname : '/admin/reservations'
  return <ReservationWorkspace current={current}>
    <ReservationPanel>
      <div className="grid justify-items-start gap-3 p-4 sm:p-6">
        <p role="alert" className="font-semibold">Reservation information could not be loaded.</p>
        <button type="button" className="admin-button min-h-11!" onClick={retry}>Try again</button>
      </div>
    </ReservationPanel>
  </ReservationWorkspace>
}
