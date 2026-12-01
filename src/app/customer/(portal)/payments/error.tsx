'use client'

import { AlertCircle } from 'lucide-react'
import '../reservations/reservations.css'
import './payments.css'

export default function PaymentError({ retry }: { retry: () => void }) {
  return <div className="reservation-module payment-module">
    <section className="customer-panel reservation-empty" role="alert">
      <span className="reservation-empty-icon"><AlertCircle size={22} aria-hidden="true" /></span>
      <h2>Couldn’t load your payments</h2><p>Try again in a moment.</p>
      <button className="customer-button customer-primary" type="button" onClick={retry}>Try again</button>
    </section>
  </div>
}
