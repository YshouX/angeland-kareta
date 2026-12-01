import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { loadAdminCustomer } from '@/lib/admin/customers'
import { passwordProvider } from '@/lib/customer/identity'
import { reservationMoney } from '@/lib/customer/reservation-payment'
import { dateText, reservationStatusLabel } from '@/lib/customer/reservation-options'
import { bookingUrl } from '../reservations/booking-filters'
import { AccountStatusForm } from './account-status-form'
import { CustomerMethods, CustomerStatus } from './customer-table'

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="grid gap-3 sm:grid-cols-2">
    {rows.map(([label, value]) => <div key={label} className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt><dd className="mt-0.5 font-semibold wrap-anywhere text-ink">{value}</dd>
    </div>)}
  </dl>
}

export async function CustomerDetail({ id, canManage, canViewReservations }: { id: bigint; canManage: boolean; canViewReservations: boolean }) {
  const customer = await loadAdminCustomer(id)
  if (!customer) return <p role="status" className="text-muted">This customer could not be found.</p>
  const { user, reservations } = customer
  const providers = new Set(user?.authAccounts.map(account => account.provider))
  const active = user?.accountStatus === 'active'
  const managed = user && (active || user.accountStatus === 'inactive') && !user.staffProfile && !user.staffRoles.length && !providers.has('reserba-credentials')
  const scope = { status: 'all', q: '', page: 1, customer: String(id) } as const
  const section = 'grid gap-3 rounded-field border border-line bg-field p-3 sm:p-4'
  return <>
    <section aria-labelledby="customer-personal-heading" className={section}>
      <h3 id="customer-personal-heading" className="font-bold text-forest">Personal information</h3>
      <Facts rows={[
        ['Full name', [customer.firstName, customer.middleName, customer.lastName, customer.suffix].filter(Boolean).join(' ')],
        ['Email address', user ? <span key="email" className="grid gap-0.5">{user.email}
          <span className="text-xs font-medium text-muted">{user.emailVerified ? 'Email verified' : 'Email unverified'}</span></span> : 'Unrecorded'],
        ['Contact number', customer.contactNumber || 'Unrecorded'],
        ['Date of birth', customer.dateOfBirth ? dateText(customer.dateOfBirth) : 'Unrecorded'],
        ['Origin location', [customer.originLocation.cityMunicipality, customer.originLocation.province].filter(Boolean).join(', ') || 'Unrecorded'],
      ]} />
    </section>
    <section aria-labelledby="customer-account-heading" className={section}>
      <h3 id="customer-account-heading" className="font-bold text-forest">Account information</h3>
      <Facts rows={[
        ['Account status', <CustomerStatus key="status" status={user?.accountStatus ?? 'guest'} />],
        ['Sign-in method', user ? <CustomerMethods key="providers" password={providers.has(passwordProvider)} google={providers.has('google')} /> : 'No online account'],
        ['Registration date', dateText(user?.createdAt ?? customer.createdAt)],
      ]} />
      {canManage && user && (managed ? <AccountStatusForm id={String(id)} active={active} />
        : <p className="text-sm text-muted">{user.accountStatus === 'locked' ? 'This account is locked.'
          : user.accountStatus === 'pending' ? 'This account is pending activation.' : 'This account has staff access.'}</p>)}
    </section>
    <section aria-labelledby="customer-reservations-heading" className={section}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h3 id="customer-reservations-heading" className="font-bold text-forest">Reservation history</h3>
        {canViewReservations && <Link href={bookingUrl(scope)} className="admin-text-action min-h-11!">View All Reservations <ArrowUpRight size={15} aria-hidden /></Link>}
      </div>
      {reservations.length > 0 ? <ul className="divide-y divide-line border-t border-line">
        {reservations.map(row => <li key={String(row.id)} className="grid gap-1.5 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="wrap-anywhere text-forest">{row.referenceCode}</strong>
            <span className="admin-status-badge" data-status={row.reservationStatus}>{reservationStatusLabel(row.reservationStatus)}</span>
          </div>
          <p className="wrap-anywhere text-sm">{[...new Set(row.items.map(item => item.facility.name))].join(', ') || 'Facility unrecorded'}</p>
          <p className="text-sm text-muted">{dateText(row.bookedStartAt)} · {reservationMoney(row).status}</p>
          {canViewReservations && <Link href={bookingUrl({ ...scope, q: row.referenceCode })} className="admin-text-action min-h-11! w-fit"
            aria-label={`View reservation ${row.referenceCode}`}>View Reservation <ArrowUpRight size={15} aria-hidden /></Link>}
        </li>)}
      </ul> : <p className="text-sm text-muted">This customer has no recorded reservations.</p>}
    </section>
  </>
}

export function CustomerDetailSkeleton() {
  return <div role="status" className="grid gap-4">
    <span className="sr-only">Loading customer details…</span>
    {[0, 1, 2].map(group => <div key={group} className="grid gap-3 rounded-field border border-line p-3">
      <Skeleton className="h-5 w-36" />
      <div className="grid gap-2 sm:grid-cols-2">
        {[0, 1].map(field => <Skeleton key={field} className="h-9 w-4/5" />)}
      </div>
    </div>)}
  </div>
}
