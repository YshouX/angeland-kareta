import { ReservationPanel } from '@/components/admin/reservation-workspace'
import { Skeleton } from '@/components/ui/skeleton'
import { PaymentNavigation } from './payment-navigation'
import { PaymentResultsSkeleton } from './payment-table'

export default function LoadingPayments() {
  return <div className="grid w-full min-w-0 gap-4 sm:gap-6">
    <PaymentNavigation />
    <ReservationPanel>
      <span role="status" className="sr-only">Loading payments…</span>
      <div className="grid gap-4 border-b border-line p-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid gap-2"><Skeleton className="h-6 w-44" /><Skeleton className="h-3.5 w-24" /></div>
          <Skeleton className="h-11 w-full md:w-2/5" />
        </div>
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2, 3].map(value => <Skeleton key={value} className="h-11 w-24 rounded-full" />)}
        </div>
      </div>
      <PaymentResultsSkeleton tab="transactions" />
    </ReservationPanel>
  </div>
}
