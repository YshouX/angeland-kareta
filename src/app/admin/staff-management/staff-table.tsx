import { AdminDataTable } from '@/components/admin/data-table'
import { AdminRowAction } from '@/components/admin/row-action'
import { Skeleton } from '@/components/ui/skeleton'
import { staffHref, type StaffFilters } from '@/lib/admin/staff-filters'
import { dateTimeText } from '@/lib/customer/reservation-options'
import type { listStaff } from '@/lib/admin/staff-accounts'

const columns = ['Staff', 'Email address', 'Assigned role', 'Account status', 'Last sign-in', 'Action']

export function StaffStatus({ active }: { active: boolean }) {
  return <span className="admin-status-badge" data-status={active ? 'confirmed' : 'cancelled'}>{active ? 'Active' : 'Disabled'}</span>
}

export function StaffTable({ rows, filters }: { rows: Awaited<ReturnType<typeof listStaff>>['rows']; filters: StaffFilters }) {
  return <AdminDataTable labels={columns} caption="Staff accounts" rows={rows.map(row => {
    const name = row.name.split(/\s+/)
    const initials = [name[0], name.length > 1 ? name.at(-1) : ''].map(word => Array.from(word ?? '')[0] ?? '').join('').toLocaleUpperCase()
    return { id: row.id, cells: [
      <span key="name" className="flex min-w-0 items-center gap-2"><span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-sage text-xs">{initials}</span>
        <span className="min-w-0 wrap-anywhere">{row.name}</span></span>,
      <span key="email" className="wrap-anywhere">{row.email}</span>,
      <span key="role" className="wrap-anywhere">{row.roles.map(role => role.name).join(', ') || 'Unassigned'}</span>,
      <StaffStatus key="status" active={row.active} />,
      row.lastSignIn ? dateTimeText(row.lastSignIn) : 'Unrecorded',
      <AdminRowAction key="details" label={`View details for ${row.name}`}
        href={staffHref(filters, { staff: row.id })} prefetch={false} scroll={false} />,
    ] }
  })} />
}

export function StaffSkeleton() {
  return <AdminDataTable labels={columns} caption="Staff accounts" skeleton="staff" rows={[0, 1, 2, 3].map(id => ({
    id: String(id), cells: columns.map(label => <Skeleton key={label} className={label === 'Action' ? 'admin-row-action-skeleton' :
      label === 'Staff' ? 'h-8 w-32 max-w-full' : label === 'Account status' ? 'h-6 w-20 max-w-full rounded-full' : 'h-4 w-4/5'} />),
  }))} />
}
