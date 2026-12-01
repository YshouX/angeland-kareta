import type { ComponentProps, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Search, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { ReservationNavigation } from './reservation-navigation'

export const reservationPill = 'inline-flex min-h-11 items-center justify-center gap-2 admin-button border border-line bg-field px-4 py-2 text-center text-sm leading-tight font-semibold text-forest hover:bg-explore data-[selected=true]:border-selected-border data-[selected=true]:bg-sage'

export function ReservationWorkspace({ current, children, navigation }: Pick<ComponentProps<typeof ReservationNavigation>, 'current'> & {
  children: ReactNode; navigation?: ReactNode
}) {
  return <div className="grid w-full min-w-0 gap-4 sm:gap-6">
    {navigation ?? <ReservationNavigation current={current} />}
    {children}
  </div>
}

export function ReservationPanel({ children }: { children: ReactNode }) {
  return <div className="admin-card shadow-[0_2px_4px_#131b0c09,0_10px_25px_#131b0c05]">
    {children}
  </div>
}

export function ReservationPanelControls({ title, count, noun, plural = noun + 's', pending, search, children, headingId }: {
  title: string; count: number; noun: string; plural?: string; pending: boolean; search: ReactNode; children: ReactNode; headingId?: string
}) {
  return <div className="grid min-w-0 gap-4 border-b border-line p-4 sm:gap-5 sm:p-6">
    <div className="grid min-w-0 items-end gap-3 md:grid-cols-[minmax(0,1fr)_min(46%,32rem)]">
      <div>
        <h2 id={headingId} tabIndex={headingId ? -1 : undefined} className="text-xl leading-tight font-bold text-forest sm:text-[22px]">{title}</h2>
        <div role="status" className="mt-1 flex min-h-5 items-center text-sm text-muted">
          {pending ? <><Skeleton className="h-3.5 w-24" /><span className="sr-only">Updating {plural}…</span></>
            : <>{count} {count === 1 ? noun : plural}</>}
        </div>
      </div>
      {search}
    </div>
    {children}
  </div>
}

export function ReservationSearch({ label, input, onSubmit, onClear }: {
  label: string; input: ComponentProps<typeof Input> & { id: string }; onSubmit: () => void; onClear: () => void
}) {
  return <form onSubmit={event => { event.preventDefault(); onSubmit() }} className="grid min-w-0 gap-1.5">
    <label htmlFor={input.id} className="text-sm font-semibold">{label}</label>
    <div className="relative min-w-0">
      <Search size={18} aria-hidden="true" className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted" />
      <Input {...input} type="search" className="min-h-11 rounded-field border border-line bg-explore/35 ps-10 pe-11 text-base shadow-none md:text-base [&::-webkit-search-cancel-button]:hidden" />
      {input.value && <button type="button" aria-label="Clear search" className="absolute inset-y-0 end-0 grid w-11 place-items-center rounded-field text-forest hover:bg-explore"
        onClick={event => { event.currentTarget.form?.querySelector('input')?.focus(); onClear() }}>
        <X size={16} aria-hidden="true" />
      </button>}
    </div>
  </form>
}

export function ReservationEmpty({ Icon, title, description, children }: {
  Icon: LucideIcon; title: string; description: string; children?: ReactNode
}) {
  return <div className="grid justify-items-center gap-3 px-4 py-10 text-center sm:gap-4 sm:py-14">
    <span className="grid size-14 place-items-center rounded-full bg-sage text-forest sm:size-16"><Icon size={25} aria-hidden="true" /></span>
    <h3 className="text-lg leading-tight font-bold text-ink">{title}</h3>
    <p className="max-w-[390px] text-sm text-pretty text-muted">{description}</p>
    {children}
  </div>
}

