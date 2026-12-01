'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, CalendarPlus, CircleCheck, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { loadWalkInOptions } from './actions'
import { WalkInForm, type WalkInResult } from './walk-in-form'
import './walk-in-dialog.css'

function WalkInBody({ onCancel, onDirty, onSubmitting, onCreated }: Pick<React.ComponentProps<typeof WalkInForm>,
  'onCancel' | 'onDirty' | 'onSubmitting' | 'onCreated'>) {
  const [options, setOptions] = useState<Awaited<ReturnType<typeof loadWalkInOptions>> | 'loading' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    loadWalkInOptions().then(
      data => { if (active) setOptions(data) },
      () => { if (active) setOptions('error') },
    )
    return () => { active = false }
  }, [attempt])

  if (options === 'loading') return <div role="status" className="flex min-h-0 flex-1 flex-col">
    <span className="sr-only">Loading walk-in reservation form</span>
    <div className="grid grid-cols-4 gap-2 border-b border-line px-3 py-2 sm:px-5">
      {[1, 2, 3, 4].map(step => <Skeleton key={step} className="h-9 w-full" />)}
    </div>
    <div className="grid content-start gap-4 p-4 sm:p-5">
      <Skeleton className="h-6 w-40 max-w-full" />
      <Skeleton className="h-11 w-60 max-w-full" />
      <Skeleton className="h-11 w-full" />
    </div>
    <div className="mt-auto flex justify-end gap-2 border-t border-line p-3 sm:px-5">
      <Skeleton className="h-11 w-20" /><Skeleton className="h-11 w-28" />
    </div>
  </div>
  if (options === 'error') return <div className="flex min-h-0 flex-1 flex-col">
    <div className="flex-1 overflow-y-auto p-4 sm:p-5"><p role="alert" className="text-sm text-error">The reservation form could not be loaded.</p></div>
    <div className="flex flex-wrap justify-end gap-2 border-t border-line p-3 sm:px-5">
      <button type="button" className="admin-button min-h-11!" onClick={onCancel}>Cancel</button>
      <button type="button" className="admin-button admin-primary min-h-11!" onClick={() => { setOptions('loading'); setAttempt(attempt + 1) }}>Try Again</button>
    </div>
  </div>
  return <WalkInForm {...options} onCancel={onCancel} onDirty={onDirty} onSubmitting={onSubmitting} onCreated={onCreated} />
}

export function WalkInReservation() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  const [created, setCreated] = useState<WalkInResult | null>(null)
  const dirty = useRef(false)
  const submitting = useRef(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)

  function close() {
    returnFocus.current = null
    dirty.current = false
    setDiscarding(false)
    setOpen(false)
  }

  function requestClose() {
    if (submitting.current || discarding) return
    if (dirty.current) {
      returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      setDiscarding(true)
    } else close()
  }

  function finish(result: WalkInResult) {
    close()
    setCreated(result)
    router.refresh()
  }

  return <>
    <Dialog open={open} onOpenChange={next => { if (next) setOpen(true); else requestClose() }}>
      <DialogTrigger ref={trigger} type="button" className="admin-button admin-primary min-h-11!">
        <CalendarPlus size={17} aria-hidden="true" />Walk-in Reservation
      </DialogTrigger>
      <DialogContent showCloseButton={false} aria-describedby={undefined} data-reservations-pause={open ? 'true' : undefined}
        onOpenAutoFocus={event => { event.preventDefault(); title.current?.focus({ preventScroll: true }) }}
        onPointerDownOutside={event => event.preventDefault()}
        overlayProps={{ onClick: event => { if (event.target === event.currentTarget) requestClose() } }}
        className="walk-in-dialog flex flex-col gap-0 overflow-hidden border-line bg-ivory p-0 shadow-lg data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 motion-reduce:animate-none">
        <div className="flex shrink-0 items-center gap-3 border-b border-line bg-ivory px-3 py-2 sm:px-5">
          <span className="grid size-9 shrink-0 place-items-center rounded-field bg-sage text-forest"><CalendarPlus size={20} aria-hidden="true" /></span>
          <DialogTitle asChild><h2 ref={title} tabIndex={-1} className="min-w-0 flex-1 text-lg leading-tight font-bold text-forest sm:text-xl">Walk-in Reservation</h2></DialogTitle>
          <DialogClose aria-label="Close walk-in reservation" disabled={isSubmitting}
            className="grid size-11 shrink-0 place-items-center rounded-control text-forest hover:bg-sage disabled:opacity-55">
            <X size={20} aria-hidden="true" />
          </DialogClose>
        </div>
        {open && <WalkInBody onCancel={requestClose} onDirty={() => { dirty.current = true }}
          onSubmitting={pending => { submitting.current = pending; setIsSubmitting(pending) }} onCreated={finish} />}
      </DialogContent>
    </Dialog>
    <AlertDialog open={discarding} onOpenChange={setDiscarding}>
      <AlertDialogContent className="z-[60] max-h-[calc(100dvh-1rem)] overflow-y-auto border-line sm:max-w-[26rem]" overlayClassName="z-[59]"
        onCloseAutoFocus={event => {
          event.preventDefault()
          const target = returnFocus.current
          returnFocus.current = null
          target?.focus({ preventScroll: true })
        }}>
        <AlertDialogTitle>Discard this reservation draft?</AlertDialogTitle>
        <AlertDialogDescription>The details you entered will be lost.</AlertDialogDescription>
        <div className="flex flex-wrap justify-end gap-2">
          <AlertDialogCancel className="admin-button min-h-11!">Keep Editing</AlertDialogCancel>
          <AlertDialogAction className="admin-button admin-destructive min-h-11!" onClick={close}>Discard Draft</AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialog>
    {created && <div className="flex w-full basis-full flex-wrap items-center gap-x-3 gap-y-2 rounded-field border border-line bg-sage/65 p-3 text-forest">
      <CircleCheck size={20} className="shrink-0" aria-hidden="true" />
      <div role="status" className="min-w-0 flex-1 wrap-anywhere">
        <h2 className="text-sm font-bold">Walk-in reservation created</h2>
        <p className="text-sm"><strong>{created.reference}</strong> · {created.status === 'confirmed' ? 'Confirmed' : 'Pending approval'}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Link href={created.href} className="admin-button min-h-11!">View Reservation <ArrowRight size={16} aria-hidden="true" /></Link>
        <button type="button" className="admin-button min-h-11!" onClick={() => { setCreated(null); trigger.current?.focus() }}>Done</button>
      </div>
    </div>}
  </>
}
