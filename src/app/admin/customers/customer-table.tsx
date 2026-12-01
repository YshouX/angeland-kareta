import { KeyRound } from 'lucide-react'
import { AdminDataTable } from '@/components/admin/data-table'
import { AdminRowAction } from '@/components/admin/row-action'
import { GoogleIcon } from '@/components/shared/google-icon'
import { Skeleton } from '@/components/ui/skeleton'
import { customerHref, customerMethods, type CustomerFilters } from '@/lib/admin/customer-filters'
import type { loadAdminCustomers } from '@/lib/admin/customers'
import { dateText } from '@/lib/customer/reservation-options'

const labels = ['Customer', 'Contact information', 'Sign-in method', 'Reservations', 'Last visit', 'Account status', 'Action']
const caption = 'Registered customers'

export function CustomerMethods({ password, google }: { password: boolean; google: boolean }) {
  return <div className="flex flex-wrap gap-x-3 gap-y-1">
    {password && <span className="inline-flex items-center gap-1.5"><KeyRound size={15} aria-hidden className="shrink-0 text-forest" />{customerMethods.password}</span>}
    {google && <span className="inline-flex items-center gap-1.5"><GoogleIcon className="size-4 shrink-0" />{customerMethods.google}</span>}
    {!password && !google && <span className="text-muted">Unrecorded</span>}
  </div>
}

export function CustomerStatus({ status }: { status: string }) {
  return <span className="admin-status-badge" data-status={status === 'active' ? 'confirmed' : undefined}>
    {status === 'active' ? 'Active' : status === 'guest' ? 'Walk-in guest' : 'Disabled'}
  </span>
}

export function CustomerTable({ rows, filters }: { rows: Awaited<ReturnType<typeof loadAdminCustomers>>['rows']; filters: CustomerFilters }) {
  return <AdminDataTable labels={labels} caption={caption} rows={rows.map(row => {
    const initials = [row.first_name, row.last_name].map(name => Array.from(name.trim())[0] ?? '').join('').toLocaleUpperCase()
    return { id: row.id, cells: [
      <span key="name" className="flex min-w-0 items-center gap-2">
        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-sage text-xs text-forest">{initials}</span>
        <span className="wrap-anywhere">{row.name}</span>
      </span>,
      <div key="contact" className="grid gap-0.5">{row.email && <span className="wrap-anywhere">{row.email}</span>}
        <span className="text-muted">{row.contact || 'Unrecorded'}</span></div>,
      row.status === 'guest' ? 'No online account' : <CustomerMethods key="methods" password={row.password} google={row.google} />,
      row.reservations,
      row.lastVisit ? dateText(row.lastVisit) : 'No completed visits',
      <CustomerStatus key="status" status={row.status} />,
      <AdminRowAction key="details" href={customerHref(filters, row.id)} prefetch={false} scroll={false} label={`View details for ${row.name}`} />,
    ] }
  })} />
}

export function CustomerResultsSkeleton() {
  return <AdminDataTable labels={labels} caption={caption} skeleton="customers" rows={[0, 1, 2].map(row => ({
    id: String(row),
    cells: labels.map((label, index) => index === 0
      ? <div className="flex items-center gap-2" key={label}><Skeleton className="size-8 shrink-0 rounded-full" /><Skeleton className="h-4 w-24 max-w-full" /></div>
      : index === 1 ? <div className="grid gap-1" key={label}><Skeleton className="h-3.5 w-4/5" /><Skeleton className="h-3 w-1/2" /></div>
        : <Skeleton key={label} className={label === 'Action' ? 'admin-row-action-skeleton' : index === 5 ? 'h-5 w-16 rounded-full' : 'h-3.5 w-4/5'} />),
  }))} />
}
