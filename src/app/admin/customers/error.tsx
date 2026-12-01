'use client'

import { ReservationPanel } from '@/components/admin/reservation-workspace'

export default function CustomerLoadError({ retry }: { retry: () => void }) {
  return <ReservationPanel>
    <div className="grid justify-items-start gap-3 p-4 sm:p-6">
      <p role="alert" className="font-semibold">Customers could not be loaded.</p>
      <button type="button" className="admin-button min-h-11!" onClick={retry}>Try again</button>
    </div>
  </ReservationPanel>
}
