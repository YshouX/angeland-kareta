'use client'

import { useActionState, useRef, useState } from 'react'
import { Check, LogIn, TriangleAlert, X } from 'lucide-react'
import { AdminConfirmation } from '@/components/admin/confirmation-dialog'
import { recordWalkInArrival, resolveBooking } from './actions'
import type { BookingFilters } from './booking-filters'

export function WalkInCheckIn({ id, reference, filters }: { id: string; reference: string; filters: BookingFilters }) {
  const [error, action, pending] = useActionState(recordWalkInArrival.bind(null, id, filters), '')
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  return <footer className="flex justify-end rounded-b-panel border-t border-line bg-sage/35 px-4 py-3 sm:px-5">
    <button type="button" ref={trigger} onClick={() => setOpen(true)} className="admin-button admin-primary min-h-11!">
      <LogIn size={17} aria-hidden="true" />Check In
    </button>
    {open && <AdminConfirmation title="Check in this walk-in?" description={reference + ' · Confirm that the party has arrived at the resort.'}
      submit="Record Arrival" action={action} pending={pending} error={error}
      onClose={() => { setOpen(false); requestAnimationFrame(() => trigger.current?.focus()) }} />}
  </footer>
}

function RejectBooking({ id, reference, customer, filters, onClose }: {
  id: string; reference: string; customer: string; filters: BookingFilters; onClose: () => void
}) {
  const [error, action, pending] = useActionState(resolveBooking.bind(null, id, filters), '')
  const [reason, setReason] = useState('')
  const reasonField = useRef<HTMLTextAreaElement>(null)

  return <AdminConfirmation title="Reject reservation?" description={`${reference} · ${customer}. The guest will be notified with your reason.`}
    submit="Reject Reservation" action={action} pending={pending} error={error} onClose={onClose} destructive initialFocus={reasonField}>
    <input type="hidden" name="decision" value="reject" />
    <label className="grid gap-2 text-sm text-muted">Reason for rejection
      <textarea ref={reasonField} name="reason" required minLength={5} maxLength={500} rows={4} readOnly={pending}
        value={reason} onChange={event => setReason(event.target.value)} placeholder="e.g. Facility is already booked for these dates"
        className="min-h-24 w-full resize-y rounded-field border border-line bg-explore/55 p-3 text-base text-ink" />
    </label>
  </AdminConfirmation>
}

export function DecisionForm({ id, cardId, reference, customer, readiness, filters }: {
  id: string; cardId: string; reference: string; customer: string; filters: BookingFilters
  readiness: { availability: string | null; payment: string | null; conflicts: string[] }
}) {
  const [error, action, pending] = useActionState(resolveBooking.bind(null, id, filters), '')
  const [rejecting, setRejecting] = useState(false)
  const rejectButton = useRef<HTMLButtonElement>(null)
  const issues = [readiness.availability, readiness.payment].filter(Boolean)
  const conflict = readiness.conflicts.length > 0
  const disabled = conflict || issues.length > 0
  const description = [conflict && `${cardId}-conflict`, issues.length > 0 && `${cardId}-requirements`].filter(Boolean).join(' ')

  return <footer data-reservations-pause={pending || rejecting ? 'true' : undefined}
    className="grid min-w-0 gap-2 rounded-b-panel border-t border-line bg-sage/35 px-4 py-3 sm:px-5">
    <form action={action} aria-busy={pending} className="flex min-w-0 flex-wrap items-center justify-end gap-2.5">
      <input type="hidden" name="decision" value="confirm" />
      <input type="hidden" name="reason" value="" />
      {disabled && <div className="flex w-full min-w-0 flex-1 basis-full items-start gap-2 text-xs text-muted @min-[44rem]:basis-auto">
        <TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
        <div>
          <p>Confirmation disabled</p>
          {issues.length > 0 && <ul id={`${cardId}-requirements`}>{issues.map(issue => <li key={issue}>{issue}</li>)}</ul>}
        </div>
      </div>}
      <button type="button" ref={rejectButton} className="admin-button admin-destructive-outline min-h-11! w-full @min-[28rem]:w-auto"
        disabled={pending} onClick={() => setRejecting(true)}><X size={17} aria-hidden="true" />Reject Reservation</button>
      <button type="submit" className="admin-button admin-primary min-h-11! w-full disabled:opacity-55 @min-[28rem]:w-auto"
        aria-describedby={description || undefined} disabled={pending || disabled}>
        <Check size={17} aria-hidden="true" />{pending ? 'Confirming…' : 'Confirm Reservation'}
      </button>
    </form>
    {pending && <p role="status" className="sr-only">Confirming reservation…</p>}
    {error && <p role="alert" className="text-sm text-error">{error}</p>}
    {rejecting && <RejectBooking id={id} reference={reference} customer={customer} filters={filters}
      onClose={() => { setRejecting(false); requestAnimationFrame(() => rejectButton.current?.focus()) }} />}
  </footer>
}
