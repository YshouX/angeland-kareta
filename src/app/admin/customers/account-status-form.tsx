'use client'

import { useActionState, useRef, useState } from 'react'
import { LockKeyhole, LockKeyholeOpen } from 'lucide-react'
import { AdminConfirmation } from '@/components/admin/confirmation-dialog'
import { changeCustomerStatus } from './actions'

export function AccountStatusForm({ id, active }: { id: string; active: boolean }) {
  const [confirm, setConfirm] = useState(false)
  const [reason, setReason] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  function close() {
    setConfirm(false)
    setReason('')
    requestAnimationFrame(() => trigger.current?.focus())
  }
  const [result, action, pending] = useActionState(async (previous: { error: string; message: string }, form: FormData) => {
    const next = await changeCustomerStatus(id, previous, form)
    if (!next.error) close()
    return next
  }, { error: '', message: '' })
  const label = active ? 'Disable Account' : 'Enable Account'
  const Icon = active ? LockKeyhole : LockKeyholeOpen
  return <div className="grid gap-2">
    <button type="button" ref={trigger} className="admin-button min-h-11! w-fit" onClick={() => setConfirm(true)}>
      <Icon size={17} aria-hidden />{label}
    </button>
    {result.message && <p className="text-sm font-semibold text-forest" role="status">{result.message}</p>}
    {confirm && <AdminConfirmation title={active ? 'Disable customer account?' : 'Enable customer account?'}
      description={active ? 'This customer will lose account access until the account is enabled again. Their reservations and payments will be kept.'
        : 'This customer will be able to sign in again using their existing methods.'}
      submit={label} action={action} pending={pending} error={result.error} onClose={close}>
      <input type="hidden" name="status" value={active ? 'inactive' : 'active'} />
      {active ? <label className="grid gap-1 text-sm font-semibold">Reason for disabling (optional)
        <textarea name="reason" maxLength={500} value={reason} onChange={event => setReason(event.target.value)}
          className="min-h-20 rounded-field border border-line bg-field p-2 text-base font-normal" />
      </label> : <input type="hidden" name="reason" value="" />}
    </AdminConfirmation>}
  </div>
}
