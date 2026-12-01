import { ReservationPanel } from '@/components/admin/reservation-workspace'
import { Skeleton } from '@/components/ui/skeleton'
import { StaffSkeleton } from './staff-table'

export default function StaffLoading() {
  return <div role="status" className="grid min-w-0 gap-4 sm:gap-6">
    <span className="sr-only">Loading staff management…</span>
    <div className="flex gap-3 border-b border-line pb-2"><Skeleton className="h-10 w-32" /><Skeleton className="h-10 w-40" /></div>
    <ReservationPanel>
      <div className="grid gap-4 border-b border-line p-4 sm:p-6">
        <div className="flex flex-wrap justify-between gap-4"><div className="grid gap-2">
          <Skeleton className="h-6 w-40" /><Skeleton className="h-4 w-24" />
        </div><Skeleton className="h-11 w-full max-w-lg" /></div>
        <div className="flex flex-wrap gap-2">{[70, 80, 95, 130].map(width => <Skeleton key={width} className="h-11 rounded-full" style={{ width }} />)}</div>
      </div>
      <StaffSkeleton />
    </ReservationPanel>
  </div>
}
