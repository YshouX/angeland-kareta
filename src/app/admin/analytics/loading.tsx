import { Skeleton } from '@/components/ui/skeleton'
import { AnalyticsSkeleton } from './analytics-skeleton'

export default function AnalyticsLoading() {
  return <div className="grid w-full min-w-0 gap-4">
    <div className="flex gap-3 border-b border-line pb-2" aria-hidden>
      {[88, 138, 73].map(width => <Skeleton key={width} className="h-10" style={{ width }} />)}
    </div>
    <div className="admin-card grid gap-3 p-4" aria-hidden>
      <Skeleton className="h-5 w-40" /><Skeleton className="h-4 w-44" />
      <div className="flex flex-wrap gap-2">{[75, 90, 100, 96, 112].map(width => <Skeleton key={width} className="h-11 rounded-full" style={{ width }} />)}</div>
    </div>
    <AnalyticsSkeleton tab="overview" />
  </div>
}
