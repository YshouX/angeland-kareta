'use client'

import { useRef, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from 'cn'

export function AdminDetailDialog({ close, title, description, focusId, className, icon, hideHeader, headerClassName, showCloseButton, contentKey, focusTitleOnOpen, dismissDisabled, children }: {
  close: string; title: ReactNode; description: ReactNode; focusId: string; children: ReactNode
  className?: string; icon?: ReactNode; hideHeader?: boolean; headerClassName?: string; showCloseButton?: boolean
  contentKey?: string; focusTitleOnOpen?: boolean; dismissDisabled?: boolean
}) {
  const router = useRouter()
  const previous = useRef<HTMLElement | null>(null)
  const content = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  return <Dialog open onOpenChange={open => { if (!open && !dismissDisabled) router.replace(close, { scroll: false }) }}>
    <DialogContent ref={content} contentKey={contentKey} className={cn('sm:max-w-xl', className)}
      showCloseButton={showCloseButton} onEscapeKeyDown={event => { if (dismissDisabled) event.preventDefault() }}
      onPointerDownOutside={event => { if (dismissDisabled) event.preventDefault() }} onOpenAutoFocus={event => {
      previous.current ??= document.activeElement instanceof HTMLElement ? document.activeElement : null
      if (focusTitleOnOpen && heading.current) {
        event.preventDefault()
        heading.current.focus()
      }
    }} onCloseAutoFocus={event => {
      event.preventDefault()
      // Replacing the panel keeps the dialog open and focus trapped.
      if (content.current?.isConnected) return
      const trigger = previous.current
      if (trigger?.isConnected && trigger !== document.body) trigger.focus()
      else document.getElementById(focusId)?.focus()
    }}>
      <header className={cn(hideHeader ? 'sr-only' : 'pe-10', icon && 'flex items-start gap-3', headerClassName)}>
        {icon}
        <div className="grid min-w-0 gap-1.5">
          <DialogTitle ref={heading} tabIndex={focusTitleOnOpen ? -1 : undefined}
            className={cn('text-xl leading-tight font-bold text-forest', focusTitleOnOpen && 'outline-none')}>{title}</DialogTitle>
          <DialogDescription className={icon ? 'wrap-anywhere text-muted' : undefined}>{description}</DialogDescription>
        </div>
      </header>
      {children}
    </DialogContent>
  </Dialog>
}
