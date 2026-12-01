'use client'

import Link from 'next/link'
import { Banknote, ClipboardCheck, Eye } from 'lucide-react'
import { Tooltip } from 'radix-ui'
import { UnavailableAction } from './unavailable-action'

const icons = { details: Eye, review: ClipboardCheck, payment: Banknote }

type Action = { action?: keyof typeof icons; label: string }
type Destination = { href: string; id?: string; scroll?: boolean; prefetch?: boolean }

export function AdminRowAction({ action = 'details', label, ...destination }: Action & (Destination | { unavailable: true })) {
  const Icon = icons[action]
  const glyph = <Icon size={19} aria-hidden="true" />
  if ('unavailable' in destination) return <UnavailableAction label={label} tooltip className="admin-row-action">{glyph}</UnavailableAction>

  return <Tooltip.Root>
    <Tooltip.Trigger asChild>
      <Link {...destination} aria-label={label} className="admin-row-action">{glyph}</Link>
    </Tooltip.Trigger>
    <Tooltip.Portal><Tooltip.Content sideOffset={6} collisionPadding={8}
      className="admin-tooltip max-w-[min(22rem,calc(100vw_-_1.5rem))] wrap-anywhere">{label}</Tooltip.Content></Tooltip.Portal>
  </Tooltip.Root>
}
