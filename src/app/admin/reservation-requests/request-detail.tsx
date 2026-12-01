import { CircleCheck, CircleAlert } from 'lucide-react'
import { adminDatabase } from '@/lib/admin/database'
import { availabilityError, requestAvailability } from '@/lib/admin/request-availability'
import { loadRequestDetail, type RequestRow } from '@/lib/admin/request-queue'
import { dateTimeText, requestLabels, requestStatusLabel, reservationStatusLabel, type RequestType } from '@/lib/customer/reservation-options'
import { Prisma } from '@/generated/prisma/client'
import { pesos } from '@/lib/customer/balance'
import { recordedMoney, reservationMoney } from '@/lib/customer/reservation-payment'
import { ReservationReviewForm } from './review-form'

export function proposalText(row: RequestRow) {
  if (row.kind === 'cancellation') return 'Cancel reservation'
  if (row.kind === 'extension') return `Extend to ${row.proposed_end ? dateTimeText(row.proposed_end) : '—'}`
  return [
    row.proposed_start && row.proposed_end && `${dateTimeText(row.proposed_start)} – ${dateTimeText(row.proposed_end)}`,
    row.pax && `${row.pax} Pax`, row.replacement,
  ].filter(Boolean).join(' · ') || 'See request details'
}

export async function RequestDetail({ id, type, canReview }: { id: bigint; type: RequestType; canReview: boolean }) {
  const reference = `${type}-${id}`
  const detail = await loadRequestDetail(type, id)
  if (!detail) return <p>Request unavailable.</p>
  const { request, booking, reviewer, reviewedAt, reviewReason } = detail
  const pending = request.status === 'pending'
  const availability = pending ? await requestAvailability(adminDatabase(), type, id.toString()) : null
  const availabilityIssue = availabilityError(availability)
  const missingRate = Boolean(pending && request.replacement && !availability?.rate)
  const blocker = availabilityIssue || (missingRate ? 'A compatible replacement rate is unavailable.' : '')
  const payment = reservationMoney(booking)

  return <>
    <header className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h3 className="font-bold text-forest">{requestLabels[type]} · {request.reference}</h3>
        <p className="text-sm">{request.customer}</p>
        <p className="admin-secondary">Submitted {dateTimeText(request.submitted)}</p>
      </div>
      <span className="admin-status-badge" data-status={pending ? 'pending' : request.status === 'approved' ? 'confirmed' : 'no_show'}>
        {requestStatusLabel(request.status)}
      </span>
    </header>
    <div className="grid gap-3 sm:grid-cols-2">
      <section className="min-w-0 space-y-1 rounded-lg border border-line bg-field p-3 text-sm [overflow-wrap:anywhere]">
        <h4 className="font-bold text-forest">Current reservation</h4>
        <p>{reservationStatusLabel(booking.reservationStatus)}{booking.guestCount !== null && ' · ' + booking.guestCount + ' Pax'}</p>
        <p>{[...new Set(booking.items.map(item => item.facility.name))].join(', ') || 'Facility unavailable'}</p>
        <p>Check-in {dateTimeText(booking.bookedStartAt)}</p>
        <p>Check-out {dateTimeText(booking.bookedEndAt)}</p>
      </section>
      <section className="min-w-0 space-y-1 rounded-lg border border-line bg-field p-3 text-sm [overflow-wrap:anywhere]">
        <h4 className="font-bold text-forest">Requested changes</h4>
        <p>{proposalText(request)}</p>
        {request.previous_end && <p>Previous check-out {dateTimeText(request.previous_end)}</p>}
        {request.hours && <p>{Number(request.hours)} additional hour(s)</p>}
        <p className="mt-2 font-semibold">Customer reason</p>
        <p className="whitespace-pre-wrap">{request.reason || 'Unavailable for this request.'}</p>
      </section>
    </div>
    {pending && (availability || blocker) && <p className="flex items-start gap-2 rounded-lg bg-sage p-3 text-sm">
      {blocker ? <CircleAlert aria-hidden="true" size={18} className="shrink-0" /> : <CircleCheck aria-hidden="true" size={18} className="shrink-0" />}
      {blocker || 'No availability or capacity conflicts found. Inventory is checked again on approval.'}
    </p>}
    <section className="space-y-1 text-sm">
      <h4 className="font-bold text-forest">Charges and payments</h4>
      <p>Verified payments {payment.paid === null ? 'Unavailable' : pesos(payment.paid)} · Balance {payment.balance === null ? 'Unavailable' : pesos(payment.balance)}</p>
      {request.charge && request.currency && <p>Extension charge {recordedMoney(new Prisma.Decimal(request.charge), request.currency)}</p>}
      {availability?.rate && availability.currency && request.replacement &&
        <p>Current replacement rate {recordedMoney(new Prisma.Decimal(availability.rate), availability.currency)}. Rate is verified on approval.</p>}
      {type === 'cancellation' && <p>Existing payment records are kept. Refunds are handled separately.</p>}
    </section>
    {pending ? canReview && <ReservationReviewForm reference={reference} revision={request.revision.toString()} blocked={Boolean(blocker)} /> :
      <section role="status" className="space-y-1 border-t border-line pt-3 text-sm">
        <h4 className="font-bold text-forest">{requestStatusLabel(request.status)}</h4>
        <p>This request is no longer awaiting review.</p>
        {(reviewer || reviewedAt) && <p>{[reviewer, reviewedAt && dateTimeText(reviewedAt)].filter(Boolean).join(' · ')}</p>}
        {reviewReason && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{reviewReason}</p>}
      </section>}
  </>
}
