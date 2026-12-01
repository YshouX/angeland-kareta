import { Skeleton } from '@/components/ui/skeleton'

export default function WebsiteLoading() {
  return <div className="grid w-full min-w-0 gap-4 sm:gap-6" role="status" data-website-skeleton>
    <span className="sr-only">Loading website content…</span>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-2">
      <div className="flex flex-wrap gap-4">{[85, 101, 124, 110, 108].map(width => <Skeleton key={width} className="h-5" style={{ width }} />)}</div>
      <Skeleton className="h-11 w-32" />
    </div>
    <div className="admin-card grid gap-4 p-4 sm:p-6">
      <Skeleton className="h-6 w-32" /><Skeleton className="h-4 w-full max-w-xs" />
      <Skeleton className="aspect-video w-full max-w-lg" />
      <Skeleton className="h-11 w-32" />
    </div>
  </div>
}
