import type { CSSProperties } from 'react'
import { ReservationPanel } from '@/components/admin/reservation-workspace'
import { Skeleton } from '@/components/ui/skeleton'

export default function SettingsLoading() {
  return <div role="status" className="grid w-full min-w-0 gap-4 sm:gap-6" data-settings-skeleton>
    <span className="sr-only">Loading settings…</span>
    <div aria-hidden="true" className="grid grid-cols-2 gap-1 border-b border-line sm:flex sm:gap-2">
      {[121, 157, 137, 194].map(width => <div key={width} className="flex min-h-12 items-center justify-center sm:w-(--tab-width)" style={{ '--tab-width': `${width}px` } as CSSProperties}>
        <Skeleton className="h-4 w-3/5 sm:w-4/5" />
      </div>)}
    </div>
    <ReservationPanel><div className="@container">
      <div className="grid gap-4 p-4 sm:p-6">
        <div className="grid gap-2"><Skeleton className="h-6 w-48" /><Skeleton className="h-4 w-96 max-w-full" /></div>
        <div className="grid min-w-0 items-start gap-5 @min-[46rem]:grid-cols-2 @min-[46rem]:gap-8">
          <div className="grid gap-4">
            <div className="grid gap-1.5"><Skeleton className="h-5 w-24" /><Skeleton className="h-11 w-full max-w-xl" /></div>
            <div className="grid gap-1.5"><Skeleton className="h-5 w-32" /><Skeleton className="h-[7.125rem] w-full max-w-3xl" /></div>
          </div>
          <div className="grid gap-4">
            <div className="grid gap-1.5"><Skeleton className="h-5 w-28" /><Skeleton className="h-16 w-full max-w-3xl" /></div>
            <div className="grid gap-4 sm:grid-cols-2 @min-[46rem]:grid-cols-1 @min-[62rem]:grid-cols-2">
              {[0, 1].map(field => <div key={field} className="grid gap-1.5"><Skeleton className="h-5 w-24" /><Skeleton className="h-11 w-full" /></div>)}
            </div>
          </div>
        </div>
      </div>
      <div className="flex gap-2 border-t border-line px-4 py-3 sm:px-6">
        <Skeleton className="h-11 w-36 grow sm:grow-0" /><Skeleton className="h-11 w-20 grow sm:grow-0" />
      </div>
    </div></ReservationPanel>
  </div>
}
