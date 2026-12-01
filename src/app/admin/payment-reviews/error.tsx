'use client'

import { ReservationPanel } from '@/components/admin/reservation-workspace'
import { PaymentNavigation } from './payment-navigation'

export default function PaymentLoadError({ retry }: { retry: () => void }) {
  return <div className="grid w-full min-w-0 gap-4 sm:gap-6">
    <PaymentNavigation />
    <ReservationPanel>
      <div className="grid justify-items-start gap-3 p-4 sm:p-6">
        <p role="alert" className="font-semibold">Payments could not be loaded.</p>
        <button type="button" className="admin-button min-h-11!" onClick={retry}>Try again</button>
      </div>
    </ReservationPanel>
  </div>
}
