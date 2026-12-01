'use client'

import Link from 'next/link'
import { useActionState, useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, KeyRound, Mail, Pencil, Phone, RefreshCw, ShieldCheck, UserCheck, UserMinus, UserPlus, UserRound, type LucideIcon } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { AdminConfirmation } from '@/components/admin/confirmation-dialog'
import { StaffPasswordInput } from '@/components/shared/staff-password-input'
import { staffPasswordMinLength } from '@/lib/admin/staff-password'
import type { StaffRoleOption, readStaff } from '@/lib/admin/staff-accounts'
import { addStaffAccount, updateStaffAccount, type StaffActionState } from './actions'

type StaffRecord = NonNullable<Awaited<ReturnType<typeof readStaff>>>
const baseState: StaffActionState = { error: '', message: '' }
const profileFields = [
  { name: 'firstName', label: 'First name', max: 100, required: true, placeholder: 'e.g. Maria' },
  { name: 'middleName', label: 'Middle name', max: 100 },
  { name: 'lastName', label: 'Last name', max: 100, required: true, placeholder: 'e.g. Santos' },
  { name: 'suffix', label: 'Suffix', max: 20, placeholder: 'Jr., III' },
  { name: 'email', label: 'Email address', max: 320, required: true, type: 'email', placeholder: 'name@company.com', Icon: Mail },
  { name: 'contactNumber', label: 'Contact number', max: 30, type: 'tel', placeholder: '+63 9XX XXX XXXX', Icon: Phone },
] as const

const sectionHeading = 'flex items-center gap-2 text-xs font-bold tracking-wide text-forest uppercase'
const fieldGrid = 'grid min-w-0 gap-x-4 gap-y-3 min-[520px]:grid-cols-2'

function ProfileFields({ staff }: { staff?: StaffRecord }) {
  const [values, setValues] = useState(() => ({
    firstName: staff?.profile?.firstName ?? '', middleName: staff?.profile?.middleName ?? '',
    lastName: staff?.profile?.lastName ?? '', suffix: staff?.profile?.suffix ?? '',
    email: staff?.email ?? '', contactNumber: staff?.profile?.contactNumber ?? '',
  }))
  function renderFields(fields: readonly (typeof profileFields)[number][]) {
    return <div className={fieldGrid}>{fields.map(field => <label key={field.name} className="grid min-w-0 gap-1 text-sm font-semibold">
      <span>{field.label}{'required' in field && <span className="text-error" aria-hidden> *</span>}</span>
      <span className="relative min-w-0">
        {'Icon' in field && <field.Icon size={16} aria-hidden className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />}
        <Input name={field.name} type={'type' in field ? field.type : 'text'} maxLength={field.max}
          placeholder={'placeholder' in field ? field.placeholder : undefined} required={'required' in field}
          className={'h-11 border-line bg-field ' + ('Icon' in field ? 'ps-9' : '')} value={values[field.name]}
          onChange={event => setValues({ ...values, [field.name]: event.target.value })} />
      </span>
    </label>)}</div>
  }
  if (staff) return renderFields(profileFields)
  return <>
    <section className="grid gap-3 border-t border-line pt-4" aria-labelledby="staff-personal-info">
      <h3 id="staff-personal-info" className={sectionHeading}><UserRound size={16} aria-hidden />Personal information</h3>
      {renderFields(profileFields.slice(0, 4))}
    </section>
    <section className="grid gap-3 border-t border-line pt-4" aria-labelledby="staff-contact-info">
      <h3 id="staff-contact-info" className={sectionHeading}><Mail size={16} aria-hidden />Contact information</h3>
      {renderFields(profileFields.slice(4))}
    </section>
  </>
}

function RoleSelect({ roles, selected }: { roles: StaffRoleOption[]; selected?: string }) {
  return <label className="grid min-w-0 gap-1 text-sm font-semibold"><span>Assigned role <span className="text-error" aria-hidden>*</span></span>
    <span className="relative min-w-0">
      <ShieldCheck size={16} aria-hidden className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
      <select name="role" required defaultValue={selected ?? ''}
        className="min-h-11 w-full appearance-none rounded-field border border-line bg-field ps-9 pe-9 text-base font-normal md:text-sm">
        <option value="" disabled>Select a staff role</option>
        {roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}
      </select>
      <ChevronDown size={16} aria-hidden className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-muted" />
    </span>
  </label>
}

function TemporaryPassword({ generate = false }: { generate?: boolean }) {
  const [password, setPassword] = useState('')
  const help = useId()
  function generatePassword() {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
    setPassword(Array.from(crypto.getRandomValues(new Uint8Array(20)), byte => alphabet[byte & 63]).join(''))
  }
  return <div className="grid min-w-0 gap-1.5">
    <div className="grid items-end gap-2 min-[520px]:grid-cols-[minmax(0,1fr)_auto]">
      <StaffPasswordInput label="Temporary password" name="password" value={password} onChange={setPassword} requiredMark descriptionId={help} />
      {generate && <button type="button" className="admin-button min-h-11! w-fit border-forest!" onClick={generatePassword}>
        <RefreshCw size={16} aria-hidden />Generate
      </button>}
    </div>
    <p id={help} className="text-xs text-muted">Use at least {staffPasswordMinLength} characters. Copy and share it privately. It expires after 24 hours and must be changed at first sign-in.</p>
  </div>
}

export function AddStaffForm({ roles, close, view }: { roles: StaffRoleOption[]; close: string; view: string }) {
  const [result, action, pending] = useActionState(addStaffAccount, baseState)
  if (!roles.length) return <p className="text-sm text-muted">Create a role in <Link href="/admin/staff-management?tab=roles" className="font-semibold text-forest underline">Roles &amp; Permissions</Link> before adding staff.</p>
  if (result.id) {
    const target = new URLSearchParams(view)
    target.set('staff', result.id)
    return <div className="grid gap-3 text-sm">
      <p className="font-semibold text-forest" role="status">{result.message}</p>
      <p>Share the sign-in email and temporary password privately. Staff set their own password before opening the workspace.</p>
      <Link href={'/admin/staff-management?' + target} className="admin-button min-h-11! w-fit">View staff account</Link>
    </div>
  }
  return <form action={action} aria-busy={pending} className="grid gap-4">
    <fieldset disabled={pending} className="grid min-w-0 gap-4">
      <ProfileFields />
      <section className="grid gap-3 border-t border-line pt-4" aria-labelledby="staff-account-access">
        <h3 id="staff-account-access" className={sectionHeading}><ShieldCheck size={16} aria-hidden />Account and access</h3>
        <RoleSelect roles={roles} />
        <TemporaryPassword generate />
      </section>
    </fieldset>
    {result.error && <p className="text-sm text-error" role="alert">{result.error}</p>}
    <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
      <Link href={close} scroll={false} className="admin-button min-h-11!" aria-disabled={pending}
        onClick={event => { if (pending) event.preventDefault() }}>Cancel</Link>
      <button type="submit" className="admin-button admin-primary min-h-11! disabled:opacity-50" disabled={pending}>
        <UserPlus size={16} aria-hidden />{pending ? 'Creating account…' : 'Create account'}
      </button>
    </div>
  </form>
}

type Mode = 'edit' | 'role' | 'enable' | 'disable' | 'reset'
const confirmations = {
  role: { title: 'Change assigned role?', submit: 'Change Role', description: 'This replaces the current role assignments. The selected role governs access on the next request.' },
  enable: { title: 'Enable staff account?', submit: 'Enable Account', description: 'The staff member can sign in and use the permissions their role grants.' },
  disable: { title: 'Disable staff account?', submit: 'Disable Account', description: 'Existing sessions end immediately. Reservation, payment, and audit records are kept.' },
  reset: { title: 'Initiate password reset?', submit: 'Set Temporary Password', description: 'Existing sessions and the current password will be revoked. The staff member must set a new password.' },
} as const

function StaffChange({ staff, roles, mode, close, saved }: {
  staff: StaffRecord; roles: StaffRoleOption[]; mode: Mode; close: () => void; saved: (message: string) => void
}) {
  const [revision] = useState(staff.revision)
  const [result, action, pending] = useActionState(async (previous: typeof baseState, form: FormData) => {
    const next = await updateStaffAccount(staff.id, previous, form)
    if (!next.error) saved(next.message)
    return next
  }, baseState)
  const hidden = <><input type="hidden" name="command" value={mode} /><input type="hidden" name="revision" value={revision} /></>
  if (mode !== 'edit') {
    return <AdminConfirmation {...confirmations[mode]} action={action} pending={pending} error={result.error} onClose={close} destructive={mode === 'disable'}>
      {hidden}
      {mode === 'role' && <RoleSelect roles={roles} selected={staff.roles.length === 1 ? staff.roles[0].id : undefined} />}
      {mode === 'reset' && <TemporaryPassword />}
    </AdminConfirmation>
  }
  return <form action={action} className="grid gap-3 rounded-panel border border-line bg-field p-4">
    <h3 className="font-bold text-forest">Edit staff information</h3>
    {hidden}
    <fieldset disabled={pending} className="min-w-0"><ProfileFields staff={staff} /></fieldset>
    {result.error && <p className="text-sm text-error" role="alert">{result.error}</p>}
    <div className="flex flex-wrap justify-end gap-2">
      <button type="button" className="admin-button min-h-11! disabled:opacity-50" onClick={close} disabled={pending}>Cancel</button>
      <button type="submit" className="admin-button admin-primary min-h-11! disabled:opacity-50" disabled={pending}>{pending ? 'Saving…' : 'Save Changes'}</button>
    </div>
  </form>
}

export function StaffActions({ staff, roles, permissions }: { staff: StaffRecord; roles: StaffRoleOption[]; permissions: ReactNode }) {
  const [mode, setMode] = useState<Mode | null>(null)
  const [message, setMessage] = useState('')
  const trigger = useRef<HTMLElement | null>(null)
  function close() {
    setMode(null)
    requestAnimationFrame(() => {
      if (trigger.current?.isConnected) trigger.current.focus()
      else document.getElementById('edit-staff-information')?.focus()
    })
  }
  const commands: { mode: Mode; label: string; Icon: LucideIcon; style?: string }[] = [
    { mode: 'edit', label: 'Edit Staff Information', Icon: Pencil, style: 'border-forest!' },
    { mode: 'reset', label: 'Initiate Password Reset', Icon: KeyRound },
    staff.active ? { mode: 'disable', label: 'Disable Account', Icon: UserMinus, style: 'admin-destructive-outline' }
      : { mode: 'enable', label: 'Enable Account', Icon: UserCheck, style: 'admin-primary' },
  ]
  function open(command: Mode, button: HTMLButtonElement) {
    trigger.current = button
    setMode(command)
    setMessage('')
  }
  return <>
    <section aria-labelledby="staff-grants-title" className="grid min-w-0 gap-3 border-t border-line py-4 sm:py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="staff-grants-title" className={sectionHeading}><ShieldCheck size={16} aria-hidden />Roles and permissions</h3>
        <button type="button" className="admin-button min-h-11! border-forest! disabled:opacity-50" disabled={!roles.length || mode !== null}
          onClick={event => open('role', event.currentTarget)}><ShieldCheck size={16} aria-hidden />Manage Permissions</button>
      </div>
      {permissions}
    </section>
    <section aria-labelledby="staff-actions-title" className="grid gap-3 border-t border-line py-4 sm:py-5">
      <h3 id="staff-actions-title" className={sectionHeading}>Account actions</h3>
      <div className="flex flex-wrap gap-2">
        {commands.map(({ mode: command, label, Icon, style }) =>
          <button key={command} id={command === 'edit' ? 'edit-staff-information' : undefined} type="button"
            className={'admin-button min-h-11! disabled:opacity-50 ' + (style ?? '')} disabled={mode !== null}
            onClick={event => open(command, event.currentTarget)}><Icon size={16} aria-hidden />{label}</button>)}
      </div>
      {message && <p role="status" className="text-sm font-semibold text-forest">{message}</p>}
      {mode && <StaffChange key={mode} staff={staff} roles={roles} mode={mode} close={close} saved={message => { setMessage(message); close() }} />}
    </section>
  </>
}
