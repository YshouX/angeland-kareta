'use client'

import { useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

export function BookingDetailsDialog({ id, close, children }: { id: string; close: string; children: ReactNode }) {
  const router = useRouter()
  const [open, setOpen] = useState(true)
  return <Dialog open={open} onOpenChange={value => {
    if (value) return
    setOpen(false)
    router.replace(close, { scroll: false })
  }}>
    <DialogContent className="block max-w-[calc(100%-1.5rem)] space-y-4 bg-ivory p-3 sm:max-w-4xl sm:p-5"
      onCloseAutoFocus={event => {
        const trigger = document.getElementById(`booking-details-${id}`) ?? document.getElementById('booking-search')
        if (trigger) { event.preventDefault(); trigger.focus({ preventScroll: true }) }
      }}>
      <DialogTitle className="pr-11 text-xl font-bold text-forest">Reservation details</DialogTitle>
      <DialogDescription className="sr-only">Customer, schedule, payments, and review actions for this reservation.</DialogDescription>
      {children}
    </DialogContent>
  </Dialog>
}
