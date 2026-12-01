import { Suspense, type ComponentProps } from 'react'
import { customerDb } from '@/lib/customer/db'
import { requireWorkspace } from '@/lib/admin/staff-auth'
import { LiveRefresh } from '@/components/shared/live-refresh'
import { ReservationNavigation } from './reservation-navigation'
import { ReservationWorkspace } from './reservation-workspace'

type WorkspaceProps = ComponentProps<typeof ReservationWorkspace>

async function QueueNavigation({ current }: Pick<WorkspaceProps, 'current'>) {
  await requireWorkspace('reservations.view')
  const [counts] = await customerDb().$queryRaw<{ bookings: number; requests: number }[]>`
    SELECT
      (SELECT count(*)::int FROM public.tblreservations WHERE reservation_status = 'pending' AND submission_key IS NOT NULL) AS bookings,
      ((SELECT count(*) FROM public.tblreservation_change_requests WHERE request_status = 'pending') +
       (SELECT count(*) FROM public.tblreservation_extensions WHERE extension_status = 'pending'))::int AS requests
  `
  return <ReservationNavigation current={current} counts={counts} />
}

export function LiveReservationWorkspace({ current, children }: WorkspaceProps) {
  return <ReservationWorkspace current={current} navigation={
    <Suspense fallback={<ReservationNavigation current={current} />}>
      <QueueNavigation current={current} />
    </Suspense>
  }>
    <LiveRefresh url="/api/admin/availability/events" event="analytics-updated" reservations />
    {children}
  </ReservationWorkspace>
}
