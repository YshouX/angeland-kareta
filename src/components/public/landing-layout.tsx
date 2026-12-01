import { ChevronDown, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from 'cn'

export const landingShell = 'mx-auto w-full max-w-[1440px] px-5 md:px-10 xl:px-14'
export const landingSection = 'scroll-mt-5 py-12 md:py-16 xl:py-20'
export const landingHeading = 'font-display text-[clamp(2.5rem,4.3vw,3.75rem)] leading-[.98] tracking-tight wrap-anywhere'
export const landingEyebrow = 'text-[11px] font-bold tracking-[.16em] text-forest'
export const landingPhoto = 'overflow-hidden rounded-panel rounded-bl-[2.5rem]'
export const landingAnchor = 'inline-flex min-h-11 w-fit items-center gap-2 border-b border-forest text-sm font-semibold text-forest hover:border-orange'

export function EditorialHeading({ id, index, heading, intro, icon: Icon }: {
  id: string; index: string; heading: ReactNode; intro?: ReactNode; icon?: LucideIcon
}) {
  return <div>
    <p className={cn(landingEyebrow, 'flex items-center gap-2')}>
      {Icon && <Icon size={16} aria-hidden />} {index}
    </p>
    <div className="mt-3 grid items-end gap-3 md:grid-cols-[minmax(0,1fr)_minmax(13rem,26%)] md:gap-8">
      <h2 id={id} className={cn(landingHeading, 'scroll-mt-5')}>{heading}</h2>
      {intro && <p className="max-w-md whitespace-pre-line text-sm wrap-anywhere text-muted">{intro}</p>}
    </div>
  </div>
}

export function IconTile({ icon: Icon }: { icon: LucideIcon }) {
  return <span className="grid size-8 shrink-0 place-items-center rounded-control bg-[var(--status-green-bg)] text-forest">
    <Icon size={17} strokeWidth={1.75} aria-hidden />
  </span>
}

export function VisitNotice({ icon: Icon, children, warning = false }: { icon: LucideIcon; children: ReactNode; warning?: boolean }) {
  return <div className={cn('flex items-start gap-3 rounded-field border p-3 text-sm', warning
    ? 'border-current/20 bg-[var(--status-amber-bg)] text-[var(--status-amber-ink)]'
    : 'border-line bg-explore')}>
    <Icon size={17} className={cn('mt-0.5 shrink-0', !warning && 'text-forest')} aria-hidden />
    <div className="min-w-0 wrap-anywhere">{children}</div>
  </div>
}

export function VisitDisclosure({ icon, title, children, grouped = false }: {
  icon: LucideIcon; title: string; children: ReactNode; grouped?: boolean
}) {
  return <details className={cn('group min-w-0', grouped ? 'border-b border-line last:border-b-0' : 'rounded-panel border border-line bg-field')}>
    <summary className={cn('flex min-h-14 cursor-pointer list-none items-center gap-3 px-3 py-2 text-left text-forest [&::-webkit-details-marker]:hidden',
      grouped ? 'font-display text-xl leading-tight' : 'text-sm font-bold md:px-4')}>
      <IconTile icon={icon} />
      <span className="min-w-0 flex-1 wrap-anywhere">{title}</span>
      <ChevronDown size={17} className="shrink-0 group-open:rotate-180 motion-safe:transition-transform" aria-hidden />
    </summary>
    <div className="space-y-3 px-3 pb-4 text-sm md:px-4">{children}</div>
  </details>
}
