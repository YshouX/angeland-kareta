import { Skeleton } from '@/components/ui/skeleton'
import type { AnalyticsQuery } from '@/lib/admin/analytics-filters'

export function AnalyticsSkeleton({ tab }: { tab: AnalyticsQuery['tab'] }) {
  return <div role="status" className="grid min-w-0 gap-4" data-analytics-skeleton={tab}>
    <span className="sr-only">Loading {tab === 'reports' ? 'report preview' : 'analytics'}…</span>
    {tab === 'reports' ? <div className="admin-card grid gap-4 p-4 sm:p-6">
      <Skeleton className="h-7 w-52 max-w-full" /><Skeleton className="h-4 w-40" />
      <div className="grid gap-2 border-t border-line pt-4">
        <Skeleton className="h-5 w-32" />
        {[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-9 w-full" />)}
      </div>
    </div> : <>
      <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 xl:[grid-template-columns:repeat(4,minmax(0,1fr))]">
        {[0, 1, 2, 3].map(i => <div key={i} className="admin-card grid min-w-0 gap-2 p-3 sm:p-4">
          <div className="flex justify-between gap-2"><Skeleton className="h-4 w-28 max-w-full" /><Skeleton className="size-8 shrink-0 sm:size-9" /></div>
          <Skeleton className="h-7 w-24 max-w-full" /><Skeleton className="h-3 w-4/5" />
        </div>)}
      </div>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        {[0, 1, 2, 3].map(i => <div key={i} className="admin-card grid min-w-0 gap-3 p-4 md:p-5">
          <Skeleton className="h-6 w-40 max-w-full" /><Skeleton className="h-3 w-1/2" />
          <Skeleton className="h-36 w-full sm:h-48" /><Skeleton className="h-12 w-full" />
        </div>)}
      </div>
    </>}
  </div>
}
