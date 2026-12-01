'use client'

import type { ReactNode, RefObject } from 'react'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog'

export function AdminConfirmation({ title, description, submit, action, pending, error, onClose, children, destructive, initialFocus }: {
  title: string; description: string; submit: string; action: (form: FormData) => void; pending: boolean
  error: string; onClose: () => void; children?: ReactNode
  destructive?: boolean; initialFocus?: RefObject<HTMLElement | null>
}) {
  return <AlertDialog open onOpenChange={open => { if (!open && !pending) onClose() }}>
    <AlertDialogContent className={`z-[60] max-h-[calc(100dvh-2rem)] overflow-y-auto ${destructive ? 'border-line bg-field sm:max-w-[440px]' : ''}`} overlayClassName="z-[59]"
      onOpenAutoFocus={event => {
        if (initialFocus?.current) { event.preventDefault(); initialFocus.current.focus() }
      }}
      onEscapeKeyDown={event => { if (pending) event.preventDefault() }}>
      <AlertDialogTitle className={destructive ? 'text-[var(--status-red-ink)]' : undefined}>{title}</AlertDialogTitle>
      <AlertDialogDescription className="wrap-anywhere">{description}</AlertDialogDescription>
      <form action={action} aria-busy={pending} className="grid gap-3">
        <input type="hidden" name="confirmed" value="yes" />
        {children}
        {error && <p role="alert" className="text-sm text-error">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <AlertDialogCancel className="admin-button" disabled={pending}>Cancel</AlertDialogCancel>
          <button type="submit" className={destructive ? 'admin-button admin-destructive min-h-11!' : 'admin-button admin-primary min-h-11!'}
            disabled={pending}>{pending ? (destructive ? 'Rejecting…' : 'Saving…') : submit}</button>
        </div>
      </form>
    </AlertDialogContent>
  </AlertDialog>
}
