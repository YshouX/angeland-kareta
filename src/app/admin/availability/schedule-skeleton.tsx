import { Skeleton } from '@/components/ui/skeleton'
import { ReservationPanel } from '@/components/admin/reservation-workspace'
import type { CalendarQuery } from '@/lib/admin/facility-schedule'

export function ScheduleSkeleton({ view = 'week' }: { view?: CalendarQuery['view'] }) {
  const columns = view === 'day' ? 6 : 7
  return <div data-reservation-skeleton="availability" role="status">
    <span className="sr-only">Loading facility schedule…</span>
    <div aria-hidden="true" className="facility-calendar-desktop border-t border-line">
      <div className="flex gap-3 bg-explore p-2 md:px-4">
        <Skeleton className="h-5 w-28 shrink-0" />
        {Array.from({ length: columns }, (_, index) => <Skeleton key={index} className="h-6 min-w-0 flex-1" />)}
      </div>
      <div className="divide-y divide-line">{[0, 1, 2, 3, 4, 5].map(row =>
        <div key={row} className="flex h-[76px] items-center gap-4 px-4">
          <Skeleton className="h-4 w-28 shrink-0" />
          <Skeleton className={`h-11 max-w-[45%] ${row % 2 === 0 ? 'ml-[18%] w-40' : 'ml-[4%] w-32'}`} />
        </div>)}</div>
    </div>
    <div aria-hidden="true" className="facility-calendar-agenda">
      {view !== 'day' && <Skeleton className="h-11 w-full" />}
      <Skeleton className="h-5 w-32" />
      {[0, 1, 2, 3].map(row => <div key={row} className="facility-calendar-agenda-row">
        <header><Skeleton className="h-4 w-32" /><Skeleton className="h-5 w-16" /></header>
        {row % 2 === 0 && <Skeleton className="h-12 w-full" />}
      </div>)}
    </div>
  </div>
}

export function ScheduleLoading() {
  return <ReservationPanel>
    <div className="facility-calendar-toolbar">
      <div className="facility-calendar-toolbar-line">
        <div><h2 className="text-xl font-bold leading-tight text-forest">Facility schedule</h2><Skeleton className="mt-2 h-4 w-36" /></div>
        <Skeleton className="h-11 w-60 max-w-full" />
      </div>
      <div className="facility-calendar-toolbar-line"><Skeleton className="h-11 w-80 max-w-full" /><Skeleton className="h-11 w-40" /></div>
    </div>
    <ScheduleSkeleton />
  </ReservationPanel>
}
