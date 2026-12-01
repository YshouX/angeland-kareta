'use client'

import { useActionState, useEffect, useRef } from 'react'
import { Check, Undo2 } from 'lucide-react'
import { DialogClose } from '@/components/ui/dialog'
import { staffRoleUndoMs } from '@/lib/admin/staff-permissions'
import { undoStaffRole } from './actions'
import './role-outcome.css'

export type UndoWindow = { auditId: string; expiresAt: number }

export function RoleOutcomeText({ text, alternate }: { text: string; alternate?: string }) {
  return <span className="grid place-items-center wrap-anywhere">
    {alternate && alternate !== text && <span aria-hidden className="invisible col-start-1 row-start-1">{alternate}</span>}
    <span className="col-start-1 row-start-1">{text}</span>
  </span>
}

export function RoleSuccessMark({ remainingMs }: { remainingMs?: number }) {
  return <span className="admin-role-success-mark relative grid size-20 shrink-0 place-items-center rounded-full bg-sage text-forest">
    {remainingMs !== undefined && <span role="progressbar" aria-label="Undo time remaining" aria-valuemin={0}
      aria-valuemax={staffRoleUndoMs / 1000} aria-valuenow={Math.ceil(remainingMs / 1000)} className="pointer-events-none absolute inset-0">
      <svg viewBox="0 0 80 80" fill="none" strokeWidth="3" aria-hidden className="size-full">
        <circle cx="40" cy="40" r="37" className="stroke-selected-border" />
        <circle cx="40" cy="40" r="37" pathLength="100" transform="rotate(-90 40 40)" strokeDasharray="100 100"
          strokeDashoffset={-100 * (1 - remainingMs / staffRoleUndoMs)}
          className="admin-role-undo-ring stroke-forest" />
      </svg>
    </span>}
    <Check size={32} strokeWidth={2.2} aria-hidden />
  </span>
}

export function RoleOutcome({ roleId, undo, remainingMs, restored, onRestored }: {
  roleId: string; undo?: UndoWindow; remainingMs: number; restored: boolean; onRestored: (name: string) => void
}) {
  const done = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const frame = requestAnimationFrame(() => done.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [restored])

  const [error, action, pending] = useActionState(async () => {
    if (!undo || Date.now() >= undo.expiresAt) return 'The 10-second undo window has expired.'
    const response = await undoStaffRole(roleId, undo.auditId)
    if (response.result) onRestored(response.result.name)
    return response.error
  }, '')

  const canOfferUndo = !!undo && !restored
  const seconds = Math.ceil(remainingMs / 1000)
  return <form action={action} aria-busy={pending} className="grid gap-2">
    <div className="flex h-10 flex-col justify-center-safe overflow-y-auto text-center text-sm leading-5 wrap-anywhere text-muted">
      {error ? <p role="alert" className="text-error">{error}</p>
        : restored ? <p>The previous role permissions have been restored.</p>
        : canOfferUndo && seconds > 0 && <p role="timer" className="tabular-nums">Undo available for {seconds}s</p>}
    </div>
    <span role="status" className="sr-only">{canOfferUndo && seconds === 0 ? 'Undo window expired.' : ''}</span>
    <div className={canOfferUndo ? 'mx-auto grid w-full max-w-xs gap-2 min-[380px]:grid-cols-2'
      : `flex items-center justify-center ${undo ? 'min-h-24 min-[380px]:min-h-11' : ''}`}>
      {canOfferUndo && <button type="submit" disabled={pending || seconds === 0}
        className="admin-button min-h-11! justify-center border-forest! disabled:opacity-50">
        <Undo2 size={17} aria-hidden />{pending ? 'Undoing changes…' : 'Undo Changes'}
      </button>}
      <DialogClose asChild><button ref={done} type="button" className="admin-button admin-primary min-h-11! min-w-24 justify-center">
        <Check size={17} aria-hidden />Done
      </button></DialogClose>
    </div>
  </form>
}
