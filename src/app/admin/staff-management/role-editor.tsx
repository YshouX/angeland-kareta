'use client'

import Link from 'next/link'
import { useActionState, useEffect, useRef, useState } from 'react'
import { CalendarDays, House, LayoutDashboard, Users, Wallet } from 'lucide-react'
import { AdminConfirmation } from '@/components/admin/confirmation-dialog'
import { AdminDetailDialog } from '@/components/admin/detail-dialog'
import { Input } from '@/components/ui/input'
import { normalizeStaffPermissions, staffPermissions, staffRoleUndoMs, type StaffPermission } from '@/lib/admin/staff-permissions'
import type { StaffRoleOption } from '@/lib/admin/staff-accounts'
import { updateStaffRole } from './actions'
import { RoleOutcome, RoleOutcomeText, RoleSuccessMark, type UndoWindow } from './role-outcome'

const icons = { Dashboard: LayoutDashboard, Reservations: CalendarDays, Payments: Wallet, Customers: Users, Facilities: House }
const updatedTitle = 'Role updated successfully'
const restoredTitle = 'Changes undone successfully.'
type RoleState = { error: string; saved?: { name: string; undo?: UndoWindow } }

export function RoleEditor({ role, close }: { role?: StaffRoleOption; close: string }) {
  const [original] = useState(() => ({ name: role?.name, revision: JSON.stringify([role?.name, role?.description, role?.permissions]) }))
  const [name, setName] = useState(role?.name ?? '')
  const [description, setDescription] = useState(role?.description ?? '')
  const [permissions, setPermissions] = useState<StaffPermission[]>(role?.permissions ?? [])
  const [confirm, setConfirm] = useState(false)
  const [restoredName, setRestoredName] = useState<string>()
  const [remainingMs, setRemainingMs] = useState(0)
  const save = useRef<HTMLButtonElement>(null)
  const changed = JSON.stringify([name.trim(), description.trim(), permissions]) !== original.revision
  const [result, action, pending] = useActionState(async (_previous: RoleState, form: FormData): Promise<RoleState> => {
    const { error, result: saved } = await updateStaffRole(role?.id ?? null, form)
    if (!saved) return { error }
    setConfirm(false)
    if (saved.undo) setRemainingMs(remainingUntil(saved.undo.expiresAt))
    return { error: '', saved }
  }, { error: '' })

  const updated = role && result.saved
  const deadline = restoredName ? undefined : updated?.undo?.expiresAt
  useEffect(() => {
    if (!deadline) return
    const timer = window.setInterval(() => {
      const left = remainingUntil(deadline)
      setRemainingMs(left)
      if (left === 0) window.clearInterval(timer)
    }, 100)
    return () => window.clearInterval(timer)
  }, [deadline])

  const title = updated
    ? <RoleOutcomeText text={restoredName ? restoredTitle : updatedTitle} alternate={updated.undo && (restoredName ? updatedTitle : restoredTitle)} />
    : role ? 'Edit role permissions' : 'Add staff role'
  const details = updated
    ? <span className="font-semibold text-ink"><RoleOutcomeText text={restoredName ?? updated.name}
      alternate={updated.undo && (restoredName ? updated.name : original.name)} /></span>
    : 'Use the module checkboxes to grant only the access staff need.'

  function toggle(key: StaffPermission, checked: boolean) {
    setPermissions(normalizeStaffPermissions(checked ? [...permissions, key] : permissions.filter(permission => permission !== key)))
  }

  const editor = !result.saved && <>
    <form className="grid min-w-0 gap-4" onSubmit={event => { event.preventDefault(); setConfirm(true) }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1.5 text-sm font-semibold">Role name
          <Input value={name} onChange={event => setName(event.target.value)} maxLength={80} required className="min-h-11" />
        </label>
        <label className="grid min-w-0 gap-1.5 text-sm font-semibold">Description (optional)
          <Input value={description} onChange={event => setDescription(event.target.value)} maxLength={240} className="min-h-11" />
        </label>
      </div>
      <div className="grid min-w-0 gap-2">
        {staffPermissions.map(({ module, view, actions }) => {
          const Icon = icons[module]
          const canView = permissions.includes(view)
          return <fieldset key={view} className="min-w-0 rounded-field border border-line px-3 pb-2">
            <legend className="px-1 text-sm font-bold text-forest"><span className="flex items-center gap-2"><Icon size={16} aria-hidden />{module}</span></legend>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={canView} onChange={event => toggle(view, event.target.checked)} className="size-5 shrink-0 accent-forest" />
              {module === 'Dashboard' ? 'View operational summaries' : 'View records'}
            </label>
            {actions.map(([key, label]) => <label key={key} className="ml-4 flex min-h-11 items-center gap-2 text-sm has-disabled:text-muted">
              <input type="checkbox" checked={permissions.includes(key)} disabled={!canView}
                onChange={event => toggle(key, event.target.checked)} className="size-5 shrink-0 accent-forest" />{label}
            </label>)}
          </fieldset>
        })}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Link href={close} scroll={false} className="admin-button min-h-11!">Cancel</Link>
        <button ref={save} type="submit" disabled={!name.trim() || !changed}
          className="admin-button admin-primary min-h-11! disabled:opacity-50">Save Changes</button>
      </div>
    </form>
    {confirm && <AdminConfirmation title="Save role permissions?" description={role
      ? 'Staff assigned this role will receive the selected access on their next request.'
      : 'The selected permissions apply when a staff member is assigned this role.'}
      submit="Save Role" error={result.error} pending={pending} action={action} onClose={() => {
        setConfirm(false)
        requestAnimationFrame(() => save.current?.focus())
      }}>
      <input type="hidden" name="name" value={name} />
      <input type="hidden" name="description" value={description} />
      <input type="hidden" name="revision" value={original.revision} />
      {permissions.map(permission => <input type="hidden" key={permission} name="permission" value={permission} />)}
    </AdminConfirmation>}
  </>

  return <AdminDetailDialog close={close} title={title} description={details} focusId="staff-roles-title"
    contentKey={updated ? 'role-outcome' : undefined}
    className={updated ? 'admin-role-outcome w-[min(26rem,calc(100%-2rem))] gap-4 border-line bg-ivory px-5 py-6 shadow-md sm:px-7 data-[state=open]:animate-none' : undefined}
    headerClassName={updated ? 'flex-col items-center pe-0 text-center' : undefined}
    showCloseButton={!updated}
    icon={updated && <RoleSuccessMark remainingMs={deadline ? remainingMs : undefined} />}>
    {updated ? <RoleOutcome roleId={role.id} undo={updated.undo} remainingMs={remainingMs}
      restored={!!restoredName} onRestored={setRestoredName} />
      : result.saved ? <div className="grid gap-3">
        <p role="status" className="text-sm font-semibold text-forest">Role saved.</p>
        <Link href={close} scroll={false} className="admin-button min-h-11! w-fit">Back to roles</Link>
      </div> : editor}
  </AdminDetailDialog>
}

function remainingUntil(deadline: number) {
  return Math.max(0, Math.min(staffRoleUndoMs, deadline - Date.now()))
}
