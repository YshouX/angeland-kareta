import { defaultReservationRequestPolicy } from './reservation-options'

export function reservationRequestPolicy(env: Readonly<Record<string, string | undefined>> = process.env) {
  function configured(value: string | undefined, fallback: number, max: number) {
    return value && /^\d{1,4}$/.test(value) && Number(value) <= max ? Number(value) : fallback
  }
  return {
    confirmedChangeNoticeHours: configured(env.RESERVATION_CONFIRMED_CHANGE_NOTICE_HOURS, defaultReservationRequestPolicy.confirmedChangeNoticeHours, 720),
    confirmedRebookingDays: configured(env.RESERVATION_CONFIRMED_REBOOKING_DAYS, defaultReservationRequestPolicy.confirmedRebookingDays, 365),
    cancellationNoticeHours: configured(env.RESERVATION_CANCELLATION_NOTICE_HOURS, defaultReservationRequestPolicy.cancellationNoticeHours, 720),
    allowConfirmedCancellation: env.RESERVATION_ALLOW_CONFIRMED_CANCELLATION === 'true',
  }
}
