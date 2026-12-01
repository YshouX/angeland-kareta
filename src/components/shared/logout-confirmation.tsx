'use client'

import { useRef, useState } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import './logout-confirmation.css'

interface LogoutConfirmationProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  action: () => Promise<void>
  restoreFocus: () => void
  clearBottomNavigation?: boolean
}

export function LogoutConfirmation({ open, onOpenChange, action, restoreFocus, clearBottomNavigation }: LogoutConfirmationProps) {
  const form = useRef<HTMLFormElement>(null)
  const submitted = useRef(false)
  const [pending, setPending] = useState(false)

  return <>
    <form ref={form} action={action} hidden />
    <AlertDialog open={open} onOpenChange={value => { if (!submitted.current) onOpenChange(value) }}>
      <AlertDialogContent
        className="logout-confirmation"
        overlayClassName="logout-confirmation-overlay"
        data-clear-bottom-nav={clearBottomNavigation || undefined}
        aria-busy={pending}
        onCloseAutoFocus={event => {
          event.preventDefault()
          restoreFocus()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Log out?</AlertDialogTitle>
          <AlertDialogDescription>Are you sure you want to log out of your account?</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel asChild>
            <Button variant="outline" disabled={pending} type="button">Cancel</Button>
          </AlertDialogCancel>
          <AlertDialogAction asChild onClick={event => {
            event.preventDefault()
            if (submitted.current || !form.current) return
            submitted.current = true
            setPending(true)
            form.current.requestSubmit()
          }}>
            <Button disabled={pending} type="button">{pending ? 'Logging out…' : 'Log out'}</Button>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>
}
