'use client'

import { useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

export function RequestReviewDialog({ close, reference, children }: { close: string; reference: string; children: ReactNode }) {
  const router = useRouter()
  const [open, setOpen] = useState(true)
  return <Dialog open={open} onOpenChange={value => {
    setOpen(value)
    if (!value) router.replace(close, { scroll: false })
  }}>
    <DialogContent className="block max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl space-y-4 bg-ivory p-4 text-ink sm:max-w-3xl sm:p-6"
      onCloseAutoFocus={event => {
        const trigger = document.getElementById(`review-${reference}`) ?? document.getElementById('requests-heading')
        if (trigger) { event.preventDefault(); trigger.focus() }
      }}>
      <DialogTitle className="pr-10 text-xl font-bold text-forest">Request details</DialogTitle>
      <DialogDescription>Request {reference}</DialogDescription>
      {children}
    </DialogContent>
  </Dialog>
}
