'use client'

import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react'
import { Check } from 'lucide-react'
import { AdminDetailDialog } from '@/components/admin/detail-dialog'
import { DialogClose } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  normalizeStaffPermissions, staffPermissions, staffRoleDescriptionLimit, staffRoleFieldErrors, staffRoleNameLimit,
  staffRoleUndoMs, type StaffPermission,
} from '@/lib/admin/staff-permissions'
import type { StaffRoleOption } from '@/lib/admin/staff-accounts'
import { updateStaffRole } from './actions'
import { roleModuleIcons, roleViewLabel } from './role-permission-display'
import { RoleOutcome, RoleOutcomeText, RoleSuccessMark, type UndoWindow } from './role-outcome'
import './role-editor.css'

const reviewTitle = 'Save role permissions?'
const updatedTitle = 'Role updated successfully'
const restoredTitle = 'Changes undone successfully.'
type SavedRole = { name: string; undo?: UndoWindow }

export function RoleEditor({ role, close }: { role?: StaffRoleOption; close: string }) {
  const [original] = useState(role)
  const [name, setName] = useState(original?.name ?? '')
  const [description, setDescription] = useState(original?.description ?? '')
  const [permissions, setPermissions] = useState<StaffPermission[]>(original?.permissions ?? [])
  const [reviewing, setReviewing] = useState(false)
  const [saved, setSaved] = useState<SavedRole>()
  const [restoredName, setRestoredName] = useState<string>()
  const [remainingMs, setRemainingMs] = useState(0)
  const [validated, setValidated] = useState(false)
  const [error, setError] = useState('')
  const [pending, startSaving] = useTransition()
  const saving = useRef(false)
  const title = useRef<HTMLSpanElement>(null)
  const continueButton = useRef<HTMLButtonElement>(null)
  const restoreReviewFocus = useRef(false)
  const nameInput = useRef<HTMLInputElement>(null)
  const descriptionInput = useRef<HTMLInputElement>(null)
  const fieldErrors = staffRoleFieldErrors(name, description)
  const revision = original && JSON.stringify([original.name, original.description, original.permissions])
  const changed = !original || JSON.stringify([name.trim(), description.trim(), permissions]) !== revision
  const undo = original ? saved?.undo : undefined
  const deadline = restoredName ? undefined : undo?.expiresAt
  const permissionCount = permissions.length + (permissions.length === 1 ? ' permission selected' : ' permissions selected')

  useEffect(() => {
    if (reviewing && !saved) title.current?.focus()
    else if (restoreReviewFocus.current) {
      restoreReviewFocus.current = false
      continueButton.current?.focus()
    }
  }, [reviewing, saved])

  useEffect(() => {
    if (!deadline) return
    const timer = window.setInterval(() => {
      const left = remainingUntil(deadline)
      setRemainingMs(left)
      if (left === 0) window.clearInterval(timer)
    }, 100)
    return () => window.clearInterval(timer)
  }, [deadline])

  function toggle(key: StaffPermission, selected: boolean) {
    setPermissions(current => normalizeStaffPermissions(selected ? [...current, key] : current.filter(permission => permission !== key)))
  }

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setValidated(true)
    if (fieldErrors.name) nameInput.current?.focus()
    else if (fieldErrors.description) descriptionInput.current?.focus()
    else if (changed) setReviewing(true)
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving.current || !reviewing || saved) return
    saving.current = true
    setError('')
    const form = new FormData()
    form.set('name', name)
    form.set('description', description)
    form.set('confirmed', 'yes')
    if (revision) form.set('revision', revision)
    for (const permission of permissions) form.append('permission', permission)
    startSaving(async () => {
      try {
        const response = await updateStaffRole(original?.id ?? null, form)
        if (response.result) {
          if (response.result.undo) setRemainingMs(remainingUntil(response.result.undo.expiresAt))
          setSaved(response.result)
        } else setError(response.error)
      } catch {
        setError('The role could not be saved. Try again.')
      } finally {
        saving.current = false
      }
    })
  }

  const formTitle = original ? 'Edit role permissions' : 'Add staff role'
  const formDescription = 'Use the module checkboxes to grant only the access staff need.'
  const reviewDescription = original
    ? 'Staff assigned this role will receive the selected access on their next request.'
    : 'These permissions apply when the role is assigned to a Staff member.'
  const successTitle = original ? (restoredName ? restoredTitle : updatedTitle) : 'Role added successfully'
  const showNameError = validated && fieldErrors.name
  const showDescriptionError = validated && fieldErrors.description

  return <AdminDetailDialog close={close} focusId={original ? 'staff-edit-role-trigger-' + original.id : 'staff-add-role-trigger'}
    title={saved ? <RoleOutcomeText text={successTitle} alternate={undo && (restoredName ? updatedTitle : restoredTitle)} />
      : <span ref={title} tabIndex={-1} className="outline-none">{reviewing ? reviewTitle : formTitle}</span>}
    description={saved ? <span className="font-semibold text-ink"><RoleOutcomeText text={restoredName ?? saved.name}
      alternate={undo && (restoredName ? saved.name : original?.name)} /></span>
      : reviewing ? reviewDescription : formDescription}
    contentKey={saved ? 'role-outcome' : undefined}
    className={saved
      ? 'admin-role-outcome w-[min(26rem,calc(100%-2rem))] gap-4 border-line bg-ivory px-5 py-6 shadow-md sm:px-7 data-[state=open]:animate-none'
      : 'staff-role-editor flex flex-col gap-0 overflow-hidden border-line p-0 shadow-dialog sm:max-w-[47.5rem]'}
    headerClassName={saved ? 'flex-col items-center pe-0 text-center' : undefined}
    icon={saved && <RoleSuccessMark remainingMs={deadline ? remainingMs : undefined} />}
    showCloseButton={!saved && !reviewing} dismissDisabled={pending}>
    {saved ? original ? <RoleOutcome roleId={original.id} undo={undo} remainingMs={remainingMs}
      restored={!!restoredName} onRestored={setRestoredName} /> : <div className="grid justify-items-center gap-3 text-center">
      <p className="text-sm text-muted">You can now assign this role to a Staff member. {permissionCount}.</p>
      <DialogClose asChild><button type="button" className="admin-button admin-primary min-h-11! justify-center">Back to roles</button></DialogClose>
    </div> : !reviewing ? <form key="edit" onSubmit={review} noValidate className="staff-role-editor-form">
      <div className="staff-role-editor-body">
        <div className="mb-3 grid min-w-0 gap-3 sm:grid-cols-2">
          <div className="grid min-w-0 content-start gap-1">
            <label htmlFor="staff-role-name" className="text-sm font-semibold">Role name</label>
            <Input ref={nameInput} id="staff-role-name" value={name} onChange={event => setName(event.target.value)}
              maxLength={staffRoleNameLimit} required placeholder="e.g. Front desk" className="min-h-11"
              aria-invalid={Boolean(showNameError)} aria-describedby={showNameError ? 'staff-role-name-error' : undefined} />
            {showNameError && <p id="staff-role-name-error" role="alert" className="text-sm text-error">{fieldErrors.name}</p>}
          </div>
          <div className="grid min-w-0 content-start gap-1">
            <label htmlFor="staff-role-description" className="text-sm font-semibold">Description <span className="font-normal text-muted">(optional)</span></label>
            <Input ref={descriptionInput} id="staff-role-description" value={description} onChange={event => setDescription(event.target.value)}
              maxLength={staffRoleDescriptionLimit} placeholder="What this role is for" className="min-h-11"
              aria-invalid={Boolean(showDescriptionError)} aria-describedby={showDescriptionError ? 'staff-role-description-error' : undefined} />
            {showDescriptionError && <p id="staff-role-description-error" role="alert" className="text-sm text-error">{fieldErrors.description}</p>}
          </div>
        </div>
        <div className="grid min-w-0 gap-2">
          {staffPermissions.map(({ module, view, actions }) => {
            const Icon = roleModuleIcons[module]
            const canView = permissions.includes(view)
            const selected = Number(canView) + actions.filter(([key]) => permissions.includes(key)).length
            const heading = 'staff-permission-' + view
            return <fieldset key={view} aria-labelledby={heading} className="staff-role-permission-card">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-forest">
                <Icon size={20} aria-hidden />
                <h3 id={heading} className="min-w-0 flex-1 font-bold wrap-anywhere">{module}</h3>
                <span className="staff-role-selected-count" data-selected={selected > 0}>{selected} selected</span>
              </div>
              <label className="staff-role-permission-row staff-role-module-access">
                <input type="checkbox" checked={canView} onChange={event => toggle(view, event.target.checked)} />
                <span>{roleViewLabel(module)}</span>
              </label>
              {actions.length > 0 && <div className="staff-role-dependent-actions">
                {actions.map(([key, label]) => <label key={key} className="staff-role-permission-row">
                  <input type="checkbox" checked={permissions.includes(key)} disabled={!canView}
                    onChange={event => toggle(key, event.target.checked)} />
                  <span>{label}</span>
                </label>)}
              </div>}
            </fieldset>
          })}
        </div>
      </div>
      <footer className="staff-role-editor-footer">
        <DialogClose asChild><button type="button" className="admin-button">Cancel</button></DialogClose>
        <button ref={continueButton} type="submit" className="admin-button admin-primary" disabled={!changed}>Continue to review</button>
      </footer>
    </form> : <form key="review" onSubmit={save} aria-busy={pending} className="staff-role-editor-form">
      <div className="staff-role-editor-body grid content-start gap-2">
        <div className="grid gap-1 rounded-panel border border-selected-border bg-sage/60 p-3 wrap-anywhere sm:p-4">
          <span className="text-sm text-muted">Role name</span>
          <strong className="text-lg text-forest">{name.trim()}</strong>
          {description.trim() && <p className="text-sm text-muted">{description.trim()}</p>}
          <p className="mt-1 text-sm font-semibold text-forest">{permissionCount}</p>
        </div>
        {!permissions.length && <p className="rounded-panel border border-dashed border-line bg-(--status-amber-bg) p-3 text-sm text-(--status-amber-ink)">
          No access is selected. Staff with this role won’t see any module. Go back to add permissions, or save it as is.
        </p>}
        {staffPermissions.filter(({ view }) => permissions.includes(view)).map(({ module, view, actions }) => <section key={view}
          className="staff-role-permission-card px-4">
          <h3 className="font-bold text-forest">{module}</h3>
          <ul className="mt-1 grid gap-1 text-sm">
            {[roleViewLabel(module), ...actions.filter(([key]) => permissions.includes(key)).map(([, label]) => label)]
              .map(label => <li key={label} className="flex gap-2 wrap-anywhere"><Check className="mt-0.5 shrink-0 text-forest" size={16} aria-hidden />{label}</li>)}
          </ul>
        </section>)}
      </div>
      <footer className="staff-role-editor-footer">
        {error && <p role="alert" className="w-full rounded-field border border-current p-2 text-sm wrap-anywhere text-error">{error}</p>}
        <button type="button" className="admin-button" disabled={pending} onClick={() => {
          setError('')
          restoreReviewFocus.current = true
          setReviewing(false)
        }}>Back to editing</button>
        <button type="submit" className="admin-button admin-primary" disabled={pending}>{pending ? 'Saving role…' : original ? 'Save changes' : 'Save role'}</button>
      </footer>
    </form>}
  </AdminDetailDialog>
}

function remainingUntil(deadline: number) {
  return Math.max(0, Math.min(staffRoleUndoMs, deadline - Date.now()))
}
