import { Skeleton } from '@/components/ui/skeleton'
import '../reservations.css'
import './reservation-details.css'

export default function LoadingReservationDetails() {
  return <div className="reservation-module reservation-detail" role="status" aria-label="Loading reservation details">
    <div className="reservation-detail-top" aria-hidden="true">
      <Skeleton className="h-11 w-36" /><Skeleton className="h-11 w-11 sm:w-40" />
    </div>
    <div className="reservation-detail-grid" aria-hidden="true">
      <div className="reservation-detail-stack">
        <div className="customer-panel reservation-detail-panel grid gap-4">
          <Skeleton className="h-6 w-52 max-w-full" />
          <div className="reservation-facts">{[1, 2, 3].map(row => <Skeleton className="h-5 w-full" key={row} />)}</div>
          <Skeleton className="h-24 w-full" />
          <div className="flex items-center gap-3"><Skeleton className="size-16 shrink-0" /><Skeleton className="h-6 w-1/2" /></div>
        </div>
        <div className="customer-panel reservation-detail-panel grid gap-3">
          <Skeleton className="h-5 w-48 max-w-full" />
          <div className="reservation-actions-buttons"><Skeleton className="h-11 w-full sm:w-36" /><Skeleton className="h-11 w-full sm:w-40" /></div>
        </div>
      </div>
      <div className="reservation-detail-stack">
        <div className="customer-panel reservation-detail-panel grid gap-3">
          <Skeleton className="h-5 w-44" />
          {[1, 2, 3, 4, 5].map(row => <div key={row} className="flex justify-between gap-3">
            <Skeleton className="h-4 w-1/2" /><Skeleton className="h-4 w-1/4" />
          </div>)}
          <Skeleton className="h-11 w-full" /><Skeleton className="h-2 w-full" />
          <Skeleton className="mt-4 h-20 w-full" />
        </div>
        <div className="customer-panel reservation-detail-panel grid gap-3">
          <Skeleton className="h-5 w-40" /><Skeleton className="h-10 w-3/4" />
        </div>
      </div>
    </div>
  </div>
}
