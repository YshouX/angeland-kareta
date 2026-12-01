'use client'

import { useActionState, useRef, useState } from 'react'
import { Banknote, Check, X } from 'lucide-react'
import { AdminConfirmation } from '@/components/admin/confirmation-dialog'
import { Input } from '@/components/ui/input'
import { amountInCents } from '@/lib/customer/payment-options'
import { pesos } from '@/lib/customer/balance'
import type { AdminPaymentFilters } from '@/lib/admin/payment-filters'
import { recordAdditionalCash, resolvePaymentProof } from './actions'

export function ReviewForm({ id, cashAmount, amount }: { id: string; cashAmount?: string; amount: string }) {
  const cash = cashAmount !== undefined
  const [decision, setDecision] = useState<'approve' | 'reject' | 'cash' | null>(null)
  const [reason, setReason] = useState('')
  const source = useRef<HTMLButtonElement | null>(null)
  const [error, action, pending] = useActionState(async (previous: string, form: FormData) => {
    const result = await resolvePaymentProof(id, previous, form)
    if (!result) setDecision(null)
    return result
  }, '')
  const confirm = (choice: NonNullable<typeof decision>, button: HTMLButtonElement) => {
    source.current = button
    setDecision(choice)
  }
  const reject = decision === 'reject'
  return <div className="flex flex-wrap gap-2" data-reservations-pause={decision || pending ? 'true' : undefined}>
    <button type="button" className="admin-button admin-primary min-h-11! max-sm:w-full" onClick={event => confirm(cash ? 'cash' : 'approve', event.currentTarget)}>
      {cash ? <Banknote size={17} aria-hidden /> : <Check size={17} aria-hidden />}
      {cash ? 'Record cash received' : 'Approve payment'}
    </button>
    {!cash && <button type="button" className="admin-button min-h-11! max-sm:w-full" onClick={event => confirm('reject', event.currentTarget)}>
      <X size={17} aria-hidden />Reject payment
    </button>}
    {decision && <AdminConfirmation title={reject ? 'Reject this payment?' : cash ? 'Record cash received?' : 'Approve this payment?'}
      description={reject ? 'The customer can read the rejection reason in Payment History.'
        : cash ? `The customer selected ${amount}. Enter the cash the resort received.` : `Credit the verified transfer of ${amount} to the reservation.`}
      submit={reject ? 'Confirm rejection' : cash ? 'Confirm cash received' : 'Confirm approval'}
      action={action} pending={pending} error={error}
      onClose={() => { setDecision(null); requestAnimationFrame(() => source.current?.focus()) }}>
      <input type="hidden" name="decision" value={decision} />
      {reject ? <label className="grid gap-1 text-sm font-semibold">Rejection reason
        <textarea name="reason" required minLength={5} maxLength={500} className="min-h-20 rounded-field border border-line bg-field p-2 text-base font-normal"
          value={reason} onChange={event => setReason(event.target.value)} />
      </label> : <input type="hidden" name="reason" value="" />}
      {cash && <label className="grid gap-1 text-sm font-semibold">Cash received (PHP)
        <Input name="cashAmount" required defaultValue={cashAmount} inputMode="decimal" maxLength={13} className="min-h-11 text-base" />
      </label>}
    </AdminConfirmation>}
  </div>
}

export function CashForm({ id, filters, maximum, requestKey, label }: {
  id: string; filters: AdminPaymentFilters; maximum: string; requestKey: string; label: string
}) {
  const [amount, setAmount] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [key] = useState(requestKey)
  const trigger = useRef<HTMLButtonElement>(null)
  const [error, action, pending] = useActionState(recordAdditionalCash.bind(null, id, filters), '')
  const cents = amountInCents(amount)
  const ceiling = BigInt(maximum)
  return <div className="grid gap-3 border-t border-line pt-4" data-reservations-pause={confirm || pending ? 'true' : undefined}>
    <label className="grid gap-1 text-sm font-semibold">Cash amount (PHP)
      <Input value={amount} inputMode="decimal" maxLength={13} onChange={event => setAmount(event.target.value)} className="min-h-11 text-base" />
    </label>
    <p className="text-sm text-muted">{label} · Up to {pesos(ceiling)} can be collected now.</p>
    {!!amount.trim() && cents === null && <p className="text-sm text-error">Enter a positive amount with up to two decimal places.</p>}
    {cents !== null && cents > ceiling && <p className="text-sm text-error">Enter an amount within the collectible balance.</p>}
    <button type="button" ref={trigger} className="admin-button admin-primary min-h-11! w-full disabled:opacity-50 sm:w-fit"
      disabled={!cents || cents > ceiling} onClick={() => setConfirm(true)}><Banknote size={17} aria-hidden />Record payment</button>
    {confirm && cents !== null && <AdminConfirmation title="Record this cash payment?"
      description={`Confirm that the resort received ${pesos(cents)} in cash.`} submit="Confirm cash payment"
      action={action} pending={pending} error={error}
      onClose={() => { setConfirm(false); requestAnimationFrame(() => trigger.current?.focus()) }}>
      <input type="hidden" name="amount" value={amount} />
      <input type="hidden" name="key" value={key} />
    </AdminConfirmation>}
  </div>
}
