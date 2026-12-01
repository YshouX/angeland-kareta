'use client'

import { useActionState, useRef, useState } from 'react'
import { CalendarClock, Pencil, X, XCircle } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { Input } from '@/components/ui/input'
import { editPendingRequest, submitReservationRequest, withdrawPendingRequest, type RequestActionState } from '@/app/customer/(portal)/reservations/actions'
import type { requestFormBooking, replacementOptions } from '@/lib/customer/reservation-form-data'
import type { RequestVersion } from '@/lib/customer/reservation-requests'
import { extensionHourlyRate, requestLabels, type RequestType } from '@/lib/customer/reservation-options'

type Booking = ReturnType<typeof requestFormBooking>
type ReplaceableItem = ReturnType<typeof replacementOptions>[number]
type EditRequest = RequestVersion & {
  date?: string; pax?: number; item?: string; replacement?: string; hours?: string; reason?: string
}
const icons = { change: Pencil, extension: CalendarClock, cancellation: XCircle }

function restoreRequestFocus(event: Event, kind: RequestType, id: string, trigger: string, preferLink = false) {
  const card = document.getElementById(kind + '-' + id)
  if (!preferLink && card?.querySelector(trigger)) return
  const link = card?.querySelector<HTMLAnchorElement>('.reservation-detail-link')
  if (link) {
    event.preventDefault()
    requestAnimationFrame(() => link.focus())
  }
}

function RequestForm(props: { booking: Booking; kind: RequestType; items: ReplaceableItem[]; edit?: EditRequest; close: () => void; saved: () => void }) {
  const { kind, close, saved } = props
  const [{ booking, items, edit }] = useState(props)
  const [state, action, pending] = useActionState(async (_state: RequestActionState, form: FormData) => {
    if (!edit) return { error: await submitReservationRequest(booking.id, booking.revision, kind, '', form) }
    const result = await editPendingRequest(booking.id, booking.revision, kind, { id: edit.id, revision: edit.revision }, form)
    if (result.saved) saved()
    return result
  }, {})
  const [date, setDate] = useState(edit?.date ?? (booking.confirmed || booking.dateOnly ? '' : booking.checkIn))
  const [pax, setPax] = useState((edit?.pax ?? booking.pax)?.toString() ?? '')
  const [item, setItem] = useState(edit?.item ?? '')
  const [replacement, setReplacement] = useState(edit?.replacement ?? '')
  const [hours, setHours] = useState(edit?.hours ?? '')
  const [reason, setReason] = useState(edit?.reason ?? '')
  const options = items.find(candidate => candidate.id === item)?.options ?? []
  return <form action={action} className="reservation-request-form">
    <div className="reservation-request-baseline">
      <strong>{booking.reference} · {booking.status}</strong>
      <p>{booking.facilities}</p><p>{booking.period}</p>{booking.pax !== null && <p>{booking.pax} Pax</p>}
    </div>
    <fieldset disabled={pending || state.conflict}>
      <legend>{kind === 'cancellation' ? 'Cancellation request' : 'Requested changes'}</legend>
      {kind === 'change' && <>
        {booking.confirmed && <p className="reservation-help">
          One rebooking is free. {booking.noticeHours > 0 && `Give at least ${booking.noticeHours} hours’ notice. `}
          Choose a date by {booking.rebookBy}.
        </p>}
        <div className="reservation-form-fields">
          <label>Requested check-in date<Input name="date" type="date" value={date} min={booking.today}
            max={booking.confirmed ? booking.rebookBy : undefined} onChange={event => setDate(event.target.value)} required /></label>
          {!booking.confirmed && !booking.dateOnly && <label>Requested Pax<Input name="pax" type="number" min="1" max="2147483647" step="1" value={pax}
            onChange={event => setPax(event.target.value)} required /></label>}
        </div>
        {!!items.length && !booking.confirmed && <div className="reservation-form-fields">
          <label>Facility to replace<select name="replacedItem" value={item} onChange={event => { setItem(event.target.value); setReplacement('') }}>
            <option value="">Keep current facilities</option>
            {items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
          {item && <label>Replacement facility<select name="replacement" value={replacement} onChange={event => setReplacement(event.target.value)} required>
            <option value="">Select a facility</option>{options.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
          </select></label>}
        </div>}
      </>}
      {kind === 'extension' && <>
        <p className="reservation-help">Current check-out is {booking.end}. Approved extensions cost ₱{extensionHourlyRate}.00 per hour and depend on availability.</p>
        <label>Additional hours<Input name="hours" type="number" min="1" max="9999" step="1" value={hours}
          onChange={event => setHours(event.target.value)} required /></label>
      </>}
      {kind === 'cancellation' && <p className="reservation-help">The resort will review the reason before cancelling this reservation.</p>}
      <label>Reason<textarea name="reason" rows={3} maxLength={1000} value={reason} onChange={event => setReason(event.target.value)} required /></label>
    </fieldset>
    {state.error && <p className="reservation-form-error" role="alert">{state.error}</p>}
    <div className="reservation-filter-footer">
      <button type="button" className="customer-button" onClick={close} disabled={pending}>Close</button>
      <button type="submit" className="customer-button customer-primary" disabled={pending || state.conflict}>
        {edit ? (pending ? 'Saving…' : 'Save changes') : (pending ? 'Submitting…' : 'Submit request')}
      </button>
    </div>
  </form>
}

export function ReservationRequestForm({ booking, kind, items = [], edit, available = true }: {
  booking: Booking; kind: RequestType; items?: ReplaceableItem[]; edit?: EditRequest; available?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const Icon = edit ? Pencil : icons[kind]
  return <><Dialog.Root open={open} onOpenChange={setOpen}>
    {available && <Dialog.Trigger className="customer-button" data-request-kind={kind}>
      <Icon size={17} aria-hidden="true" />{edit ? 'Edit request' : 'Request ' + requestLabels[kind]}
    </Dialog.Trigger>}
    <Dialog.Portal>
      <Dialog.Overlay className="customer-overlay" />
      <Dialog.Content className="customer-sheet reservation-form-sheet" data-reservations-pause="true"
        onCloseAutoFocus={event => { if (edit) restoreRequestFocus(event, kind, edit.id, '[data-request-kind]') }}>
        <Dialog.Title>{edit ? 'Edit request' : 'Request ' + requestLabels[kind]}</Dialog.Title>
        <Dialog.Description>Your current reservation stays in effect while the resort reviews your request.</Dialog.Description>
        <Dialog.Close className="customer-sheet-close" aria-label="Close request"><X size={20} /></Dialog.Close>
        <RequestForm booking={booking} kind={kind} items={items} edit={edit} close={() => setOpen(false)}
          saved={() => { setOpen(false); setNotice('Request updated. It is still awaiting review.') }} />
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>{notice && <span className="sr-only" role="status">{notice}</span>}</>
}

function WithdrawForm({ bookingId, kind, request, close, saved }: {
  bookingId: string; kind: RequestType; request: RequestVersion; close: () => void; saved: () => void
}) {
  const [version] = useState(request)
  const [state, action, pending] = useActionState(async () => {
    const result = await withdrawPendingRequest(bookingId, kind, version)
    if (result.saved) saved()
    return result
  }, {} as RequestActionState)
  return <form action={action} className="reservation-request-form">
    {state.error && <p role="alert" className="reservation-form-error">{state.error}</p>}
    <div className="reservation-filter-footer">
      <button type="button" className="customer-button" onClick={close} disabled={pending}>Keep request</button>
      <button type="submit" className="customer-button reservation-withdraw-button" disabled={pending || state.conflict}>
        {pending ? 'Withdrawing…' : 'Withdraw request'}
      </button>
    </div>
  </form>
}

export function WithdrawRequest({ booking, kind, request, available }: {
  booking: Booking; kind: RequestType; request: RequestVersion; available: boolean
}) {
  const [open, setOpen] = useState(false)
  const withdrawn = useRef(false)
  return <Dialog.Root open={open} onOpenChange={next => {
    if (next) withdrawn.current = false
    setOpen(next)
  }}>
    {available && <Dialog.Trigger className="customer-button" data-request-withdraw><XCircle size={17} aria-hidden="true" />Withdraw request</Dialog.Trigger>}
    <Dialog.Portal>
      <Dialog.Overlay className="customer-overlay" />
      <Dialog.Content className="customer-sheet reservation-form-sheet" data-reservations-pause="true"
        onCloseAutoFocus={event => restoreRequestFocus(event, kind, request.id, '[data-request-withdraw]', withdrawn.current)}>
        <Dialog.Title>Withdraw request?</Dialog.Title>
        <Dialog.Description>This withdraws your request. It does not cancel your reservation.</Dialog.Description>
        <Dialog.Close className="customer-sheet-close" aria-label="Close confirmation"><X size={20} /></Dialog.Close>
        <WithdrawForm bookingId={booking.id} kind={kind} request={request} close={() => setOpen(false)}
          saved={() => { withdrawn.current = true; setOpen(false) }} />
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
