import Link from 'next/link'
import { CalendarDays, Clock3, Inbox } from 'lucide-react'

const sections = {
  '/admin/reservations': { label: 'Bookings', Icon: CalendarDays },
  '/admin/reservation-requests': { label: 'Requests', Icon: Inbox },
  '/admin/availability': { label: 'Availability', Icon: Clock3 },
} as const
export const adminSectionTab = 'inline-flex min-h-12 min-w-0 items-center justify-center gap-1.5 border-b-[3px] border-transparent px-1 py-2 text-xs font-semibold text-muted hover:bg-sage/45 aria-[current=page]:border-forest aria-[current=page]:font-bold aria-[current=page]:text-forest sm:gap-2.5 sm:px-4 sm:text-base'

export function ReservationNavigation({ current, counts }: {
  current: keyof typeof sections; counts?: { bookings: number; requests: number }
}) {
  return <nav className="grid grid-cols-3 gap-1 border-b border-line sm:flex sm:gap-2" aria-label="Reservation sections">
    {Object.entries(sections).map(([href, { label, Icon }]) => {
      const count = (href === '/admin/reservations' ? counts?.bookings : href === '/admin/reservation-requests' ? counts?.requests : 0) ?? 0
      return <Link key={href} href={href} aria-current={href === current ? 'page' : undefined}
        aria-label={label} aria-description={count ? `${count} awaiting ${label === 'Bookings' ? 'approval' : 'review'}` : undefined}
        className={`${adminSectionTab} max-sm:flex-wrap max-sm:content-center max-sm:gap-y-0`}>
        <Icon size={17} aria-hidden="true" className="shrink-0 max-[390px]:hidden" />{label}
        {count > 0 && <span aria-hidden="true"
          className="inline-flex min-w-5 justify-center rounded-full bg-[var(--status-amber-bg)] px-1.5 py-0.5 text-[11px] leading-tight font-bold text-[var(--status-amber-ink)]">
          {count > 99 ? '99+' : count}
        </span>}
      </Link>
    })}
  </nav>
}
