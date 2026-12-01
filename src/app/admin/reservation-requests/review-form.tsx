'use client'

import { useActionState, useState } from 'react'
import { Button } from '@/components/ui/button'
import { reviewReservationRequest } from './actions'

export function ReservationReviewForm({ reference, revision, blocked }: { reference: string; revision: string; blocked: boolean }) {
  const [decision, setDecision] = useState<'approved' | 'rejected' | null>(null)
  const [reviewedRevision, setReviewedRevision] = useState(revision)
  const [error, action, pending] = useActionState(reviewReservationRequest.bind(null, reference, reviewedRevision), '')
  const [reason, setReason] = useState('')
  const changed = reviewedRevision !== revision

  function choose(next: 'approved' | 'rejected') {
    setReviewedRevision(revision)
    setDecision(next)
  }

  return <form action={action} aria-busy={pending} data-reservations-pause={pending || decision ? 'true' : undefined} className="grid gap-3 border-t border-line pt-4">
    {!decision ? <div className="flex flex-wrap gap-2">
      <Button type="button" onClick={() => choose('approved')} disabled={blocked}>Approve request</Button>
      <Button type="button" variant="outline" onClick={() => choose('rejected')}>Reject request</Button>
    </div> : <fieldset disabled={pending} className="grid min-w-0 gap-3">
      <legend className="mb-2 font-bold text-forest">
        {decision === 'approved' ? 'Confirm approval' : 'Confirm rejection'}
      </legend>
      <input type="hidden" name="decision" value={decision} />
      {decision === 'rejected' ? <label className="grid gap-1 text-sm font-semibold">
        Reason for rejection
        <textarea name="reason" value={reason} onChange={event => setReason(event.target.value)} required maxLength={1000}
          rows={3} className="min-w-0 rounded-lg border border-input p-2 text-base font-normal" />
      </label> : <p className="text-sm text-muted">Approval applies the requested change to the reservation.</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending || changed || (decision === 'rejected' && !reason.trim())}>
          {decision === 'approved' ? (pending ? 'Approving…' : 'Confirm approval') : (pending ? 'Rejecting…' : 'Confirm rejection')}
        </Button>
        <Button type="button" variant="outline" onClick={() => setDecision(null)}>Cancel decision</Button>
      </div>
    </fieldset>}
    {pending && <span className="sr-only" role="status">Saving decision</span>}
    {error && <p role="alert" className="text-sm text-error">{error}</p>}
  </form>
}
