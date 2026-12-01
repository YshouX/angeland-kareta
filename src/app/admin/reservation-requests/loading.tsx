import { ReservationWorkspace } from '@/components/admin/reservation-workspace'
import { ReservationLoading } from '@/components/admin/reservation-skeleton'

export default function Loading() {
  return <ReservationWorkspace current="/admin/reservation-requests"><ReservationLoading view="requests" /></ReservationWorkspace>
}
