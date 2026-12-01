'use client'

import { useActionState } from 'react'
import { updateAdministratorName } from '@/app/admin/actions'
import { Input } from '@/components/ui/input'

export function AdminAccountForm({ name }: { name: string }) {
  const [status, action, pending] = useActionState(updateAdministratorName, '')
  return <form action={action}>
    <label htmlFor="admin-account-name">Full name</label>
    <Input id="admin-account-name" name="name" autoComplete="name" required maxLength={100} defaultValue={name} />
    <button className="admin-button admin-primary" disabled={pending}>{pending ? 'Saving…' : 'Save changes'}</button>
    {status && <p role="status">{status}</p>}
  </form>
}
