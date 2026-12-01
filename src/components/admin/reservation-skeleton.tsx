import { Skeleton } from '@/components/ui/skeleton'
import { ReservationPanel } from './reservation-workspace'

export type ReservationView = 'bookings' | 'requests'
export const bookingGrid = 'grid min-w-0 items-start gap-4 bg-explore/25 p-3 sm:gap-5 sm:p-5 @min-[74rem]:grid-cols-2'

export function ReservationResultsSkeleton({ view }: { view: ReservationView | 'booking-list' }) {
  if (view !== 'bookings') return <div aria-hidden="true" className="admin-table-scroll pt-2" data-reservation-skeleton={view === 'booking-list' ? 'bookings' : view}>
    <table>
      <thead><tr>{Array.from({ length: 8 }, (_, index) => <th key={index} data-field={index === 7 ? 'action' : undefined}><Skeleton className="h-3 w-4/5" /></th>)}</tr></thead>
      <tbody>{[0, 1, 2].map(row => <tr key={row}>
        {Array.from({ length: 8 }, (_, index) => <td key={index} data-field={index === 7 ? 'action' : undefined}>
          <Skeleton className={index === 7 ? 'admin-row-action-skeleton' : index === 6 ? 'h-5 w-16 max-w-full rounded-full' : 'h-3.5 w-4/5'} />
        </td>)}
      </tr>)}</tbody>
    </table>
  </div>
  return <div aria-hidden="true" className={bookingGrid} data-reservation-skeleton="bookings">
    {[0, 1].map(row => <div key={row} className="admin-card @container grid min-w-0">
      <div className="flex items-start gap-3 p-4 sm:px-5">
        <Skeleton className="size-9 shrink-0 rounded-field" />
        <div className="grid min-w-0 flex-1 gap-2"><Skeleton className="h-4 w-32 max-w-full" /><Skeleton className="h-3 w-20 max-w-full" /></div>
        <Skeleton className="ml-auto h-5 w-20 shrink-0 rounded-full" />
      </div>
      <div className="grid gap-px border-t border-line bg-line @min-[34rem]:grid-cols-2 @min-[46rem]:grid-cols-3 @min-[34rem]:[&>div:last-child]:col-span-2 @min-[46rem]:[&>div:last-child]:col-span-1">
        {[0, 1, 2].map(field => <div key={field} className="grid min-w-0 gap-2 bg-field p-4 sm:px-5">
          <Skeleton className="h-3 w-20" /><Skeleton className="h-4 w-40 max-w-full" /><Skeleton className="h-3 w-32 max-w-full" />
        </div>)}
      </div>
      <div className="grid gap-3 border-t border-line p-4 sm:px-5">
        <Skeleton className="h-3 w-36" />
        <div className="grid gap-3 @min-[32rem]:grid-cols-2 @min-[32rem]:gap-10">
          {[0, 1].map(field => <Skeleton key={field} className="h-9 w-48 max-w-full" />)}
        </div>
      </div>
      <div className="grid gap-3 border-t border-line p-4 sm:px-5">
        <Skeleton className="h-3 w-32" />
        <div className="grid gap-2 @min-[32rem]:grid-cols-3">
          {[0, 1, 2].map(field => <Skeleton key={field} className="h-16 rounded-panel" />)}
        </div>
        <Skeleton className="h-9 w-32" />
      </div>
      <div className="flex flex-wrap justify-end gap-2 rounded-b-panel border-t border-line bg-sage/35 px-4 py-3 sm:px-5">
        <Skeleton className="h-11 w-full @min-[28rem]:w-40" /><Skeleton className="h-11 w-full @min-[28rem]:w-40" />
      </div>
    </div>)}
  </div>
}

export function ReservationLoading({ view }: { view: ReservationView }) {
  return <ReservationPanel>
    <span role="status" className="sr-only">{`Loading ${view}…`}</span>
    <div className="grid gap-4 border-b border-line p-4 sm:gap-5 sm:p-6">
      <div className="grid items-end gap-3 md:grid-cols-[minmax(0,1fr)_min(46%,32rem)]">
        <div className="grid gap-2"><Skeleton className="h-6 w-40" /><Skeleton className="h-3.5 w-24" /></div>
        <div className="grid gap-2"><Skeleton className="h-3.5 w-32" /><Skeleton className="h-11 w-full rounded-field" /></div>
      </div>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: view === 'requests' ? 8 : 2 }, (_, index) =>
          <Skeleton key={index} className={view === 'requests' ? 'h-11 w-24 rounded-full' : 'h-11 w-36 rounded-full'} />)}
      </div>
    </div>
    <ReservationResultsSkeleton view={view === 'bookings' ? 'booking-list' : view} />
  </ReservationPanel>
}

export function RequestDetailSkeleton() {
  return <div className="grid gap-4" data-reservation-skeleton="request-details">
    <span role="status" className="sr-only">Loading request details…</span>
    <div className="grid gap-2"><Skeleton className="h-5 w-40" /><Skeleton className="h-3.5 w-32" /></div>
    <div className="grid gap-3 sm:grid-cols-2">
      {[0, 1].map(section => <div key={section} className="grid gap-2 rounded-field border border-line p-3">
        <Skeleton className="h-4 w-32 max-w-full" /><Skeleton className="h-3.5 w-4/5" /><Skeleton className="h-3.5 w-3/5" />
      </div>)}
    </div>
    <Skeleton className="h-10 w-full" />
    <Skeleton className="h-4 w-52 max-w-full" />
    <div className="flex flex-wrap gap-2 border-t border-line pt-4"><Skeleton className="h-11 w-36" /><Skeleton className="h-11 w-32" /></div>
  </div>
}
