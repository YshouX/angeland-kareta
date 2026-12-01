'use client'

import { AlertCircle } from 'lucide-react'
import './reservations.css'

export default function ReservationError({ retry }: { retry: () => void }) {
  return <div className="reservation-module"><section className="customer-panel reservation-empty" role="alert">
    <span className="reservation-empty-icon"><AlertCircle size={22} aria-hidden="true" /></span>
    <h2>Couldn’t load your reservations</h2>
    <p>Try again in a moment.</p>
    <button className="customer-button customer-primary" type="button" onClick={retry}>Try again</button>
  </section></div>
}
