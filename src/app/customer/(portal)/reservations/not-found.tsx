import Link from 'next/link'
import { CalendarX } from 'lucide-react'
import { reservationsPath } from '@/lib/customer/reservation-options'
import './reservations.css'

export default function ReservationNotFound() {
  return <div className="reservation-module"><section className="customer-panel reservation-empty">
    <span className="reservation-empty-icon"><CalendarX size={22} aria-hidden="true" /></span>
    <h2>Reservation unavailable</h2>
    <p>This reservation couldn’t be found in your account.</p>
    <Link className="customer-button customer-primary" href={reservationsPath}>Back to Reservations</Link>
  </section></div>
}
