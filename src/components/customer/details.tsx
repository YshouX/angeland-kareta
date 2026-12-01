'use client'

import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'

export function Details({ label, title, children, className = 'customer-detail-link', identity, contentClassName }: {
  label: string; title: string; children: ReactNode; className?: string; identity?: string; contentClassName?: string
}) {
  return <Dialog><DialogTrigger className={className} aria-label={identity ? label + ' ' + identity : undefined}>{label}<ChevronRight size={15} aria-hidden="true" /></DialogTrigger>
    <DialogContent aria-describedby={undefined} className={contentClassName ?? 'max-h-[85dvh] overflow-y-auto rounded-field border-line bg-field'}>
      <DialogTitle className="pr-8 text-forest">{title}</DialogTitle>
      <div className="grid gap-3 text-sm text-ink">{children}</div>
    </DialogContent>
  </Dialog>
}
