'use client'

import { usePathname } from 'next/navigation'
import { Skeleton } from '@/components/ui/skeleton'

export default function Loading() {
  const pathname = usePathname()

  if (pathname !== '/admin/facilities') return <section role="status" className="@container grid w-full min-w-0 gap-4">
    <span className="sr-only">Loading facility details…</span>
    <div className="flex flex-wrap justify-between gap-3">
      <div className="grid min-w-0 gap-2"><Skeleton className="h-8 w-28" /><Skeleton className="h-8 w-56 max-w-full" />
        <Skeleton className="h-4 w-28" /></div>
      <Skeleton className="h-11 w-32" />
    </div>
    <div className="grid gap-4 @min-[49rem]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="admin-card grid gap-4 p-4"><Skeleton className="h-5 w-32" />
        <div className="grid gap-3 @min-[34rem]:grid-cols-3">
          {[0, 1, 2].map(item => <Skeleton key={item} className="h-9 w-full" />)}
        </div>
        <Skeleton className="h-4 w-3/4" />
      </div>
      <div className="admin-card grid gap-2 p-4"><Skeleton className="h-5 w-28" /><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
    </div>
    <div className="admin-card grid gap-3 p-4"><Skeleton className="h-5 w-36" /><Skeleton className="h-16 w-full" /></div>
    <div className="admin-card grid gap-3 p-4"><Skeleton className="h-5 w-32" /><Skeleton className="aspect-video w-full max-w-60" /></div>
  </section>

  return <section className="admin-facility-index grid min-w-0 gap-4" role="status" aria-label="Loading facilities">
    <span className="sr-only">Loading facilities…</span>
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="grid w-full max-w-sm gap-1"><Skeleton className="h-5 w-28" /><Skeleton className="h-11 w-full" /></div>
      <Skeleton className="h-11 w-32" />
    </div>
    <div className="admin-card admin-facility-filters">
      {[5, 4].map(count => <div key={count} className="grid min-w-0 gap-1">
        <Skeleton className="h-5 w-24" />
        <div className="flex flex-wrap gap-1.5">
          {Array.from({ length: count }, (_, i) => <Skeleton key={i} className="h-11 w-20 rounded-control sm:w-24" />)}
        </div>
      </div>)}
      <Skeleton className="ml-auto h-[3.125rem] w-24" />
    </div>
    <Skeleton className="h-4 w-24" />
    <div className="admin-facility-grid">
      {[0, 1, 2, 3].map(i => <div key={i} className="admin-facility-card">
        <div className="admin-facility-card-cover">
          <Skeleton className="absolute inset-0 rounded-none" />
          <Skeleton className="admin-facility-card-status h-6 w-20 rounded-full bg-ivory" />
          <Skeleton className="admin-facility-card-capacity h-7 w-24" />
        </div>
        <div className="admin-facility-card-body">
          <div className="grid gap-1"><Skeleton className="h-6 w-3/4" /><Skeleton className="h-5 w-1/2" /></div>
          <div className="admin-facility-card-rates">
            {[0, 1].map(rate => <div key={rate} className="admin-facility-card-rate grid gap-1">
              <Skeleton className="h-4 w-3/4" /><Skeleton className="h-6 w-2/3" />
            </div>)}
          </div>
          <Skeleton className="admin-facility-card-action h-11 rounded-control" />
        </div>
      </div>)}
    </div>
  </section>
}
