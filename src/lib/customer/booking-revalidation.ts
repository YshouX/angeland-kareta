import { revalidatePath } from 'next/cache'

export function revalidateBookings() {
  for (const path of ['/admin', '/admin/reservations', '/admin/reservation-requests', '/admin/availability', '/admin/payment-reviews',
    '/customer', '/customer/reservations', '/customer/payments', '/customer/facilities']) revalidatePath(path)
  revalidatePath('/customer/reservations/[reservationId]', 'page')
}
