import { ReservationWorkspace } from '@/components/admin/reservation-workspace'
import { ScheduleLoading } from './schedule-skeleton'
import './availability.css'

export default function Loading() {
  return <ReservationWorkspace current="/admin/availability"><ScheduleLoading /></ReservationWorkspace>
}
