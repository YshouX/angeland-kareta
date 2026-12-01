'use client'

import { useActionState, useId, useState } from 'react'
import { Check, Circle, CircleCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { StaffPasswordInput } from '@/components/shared/staff-password-input'
import { staffPasswordMinLength, validStaffPassword } from '@/lib/admin/staff-password'
import { setStaffPassword } from './actions'

export function StaffPasswordForm() {
  const [error, action, pending] = useActionState(setStaffPassword, '')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const requirementsId = useId()
  const valid = validStaffPassword(password)
  const matching = password.length > 0 && password === confirmation
  const requirements = [
    { label: 'At least ' + staffPasswordMinLength + ' characters', met: valid },
    { label: 'Passwords match', met: matching },
  ]
  return <form action={action} aria-busy={pending} className="grid min-w-0 gap-4">
    <fieldset disabled={pending} className="grid min-w-0 gap-3">
      <StaffPasswordInput label="New password" name="password" value={password} onChange={setPassword}
        placeholder="Enter your new password" descriptionId={requirementsId} />
      <StaffPasswordInput label="Confirm password" name="confirm" value={confirmation} onChange={setConfirmation}
        placeholder="Re-enter your password" descriptionId={requirementsId} />
    </fieldset>
    <ul id={requirementsId} aria-live="polite" className="grid gap-1.5 rounded-field bg-explore px-3 py-2.5 text-sm">
      {requirements.map(({ label, met }) => {
        const Icon = met ? CircleCheck : Circle
        return <li key={label} className="flex items-center gap-2" data-satisfied={met}>
          <Icon size={16} className={met ? 'text-forest' : 'text-muted'} aria-hidden />
          <span className={met ? 'text-ink' : 'text-muted'}>{label}<span className="sr-only">{met ? ', met' : ', not met'}</span></span>
        </li>
      })}
    </ul>
    {error && <p role="alert" className="rounded-field border border-line bg-field p-3 text-sm text-error">{error}</p>}
    <Button disabled={pending || !valid || !matching} className="min-h-11 w-full gap-2 font-semibold">
      <Check size={17} aria-hidden />{pending ? 'Saving password…' : 'Save password'}
    </Button>
  </form>
}
