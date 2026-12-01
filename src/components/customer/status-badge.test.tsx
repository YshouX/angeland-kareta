import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { transactionStatuses } from '@/lib/customer/payment-options'
import { reservationStatuses, reservationStatusLabel, requestStatusLabel } from '@/lib/customer/reservation-options'
import { StatusBadge } from './status-badge'

it('covers the stored reservation and request statuses and customer payment labels', () => {
  const check = (labels: readonly string[], tones: readonly string[]) => {
    expect(labels.map(status => renderToStaticMarkup(<StatusBadge status={status} />).match(/data-tone="([^"]+)"/)?.[1])).toEqual(tones)
  }
  check([...reservationStatuses.current, ...reservationStatuses.history].map(reservationStatusLabel),
    ['pending', 'success', 'active', 'complete', 'neutral', 'neutral', 'danger'])
  check(['pending', 'approved', 'rejected', 'cancelled'].map(requestStatusLabel),
    ['pending', 'success', 'danger', 'neutral'])
  check(Object.values(transactionStatuses), ['pending', 'active', 'success', 'success', 'danger', 'danger', 'neutral', 'refund'])
  check(['Cash due at resort', 'Payment under review', 'Payment confirmed', 'Partially paid', 'Fully paid', 'Proof of payment not accepted'],
    ['pending', 'pending', 'success', 'pending', 'success', 'danger'])
  check(['Payment Pending Review', 'Expired', 'No Show', 'Voided', 'Unknown status', 'Maintenance'],
    ['pending', 'neutral', 'neutral', 'neutral', 'neutral', 'pending'])
  expect(renderToStaticMarkup(<StatusBadge status="Payment Pending Review" />)).toContain('Awaiting Verification')
})
