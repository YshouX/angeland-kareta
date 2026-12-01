import { ReservationPanel } from '@/components/admin/reservation-workspace'
import { Skeleton } from '@/components/ui/skeleton'
import { AuditSkeleton } from './audit-table'

export default function AuditLoading() {
  return <ReservationPanel><div role="status">
    <span className="sr-only">Loading system activity…</span>
    <div className="grid gap-4 border-b border-line p-4 sm:p-6">
      <div className="flex flex-wrap justify-between gap-4"><div className="grid gap-2">
        <Skeleton className="h-6 w-40" /><Skeleton className="h-4 w-24" />
      </div><Skeleton className="h-11 w-full max-w-lg" /></div>
      <div className="flex flex-wrap gap-2">{[80, 65, 94, 110, 75, 105, 120].map(width =>
        <Skeleton key={width} className="h-11 rounded-full" style={{ width }} />)}</div>
    </div>
    <AuditSkeleton />
  </div></ReservationPanel>
}
