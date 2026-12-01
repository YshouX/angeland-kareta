import { Skeleton } from '@/components/ui/skeleton'
import '../reservations/reservations.css'
import './payments.css'

export default function LoadingPayments() {
  return <div className="reservation-module payment-module" role="status" aria-label="Loading payments">
    <div className="customer-panel customer-skeleton" aria-hidden="true"><span /><span /><span /></div>
    <div className="reservation-tabs payment-tabs" aria-hidden="true">
      <Skeleton className="h-11 w-24" /><Skeleton className="h-11 w-36" />
    </div>
    {[1, 2, 3].map(index => <div className="customer-panel customer-skeleton" key={index} aria-hidden="true"><span /><span /><span /></div>)}
  </div>
}
