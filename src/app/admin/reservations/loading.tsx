import { ReservationWorkspace } from '@/components/admin/reservation-workspace'
import { ReservationLoading } from '@/components/admin/reservation-skeleton'

export default function Loading() {
  return <ReservationWorkspace current="/admin/reservations"><ReservationLoading view="bookings" /></ReservationWorkspace>
}
