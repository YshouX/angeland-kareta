import Link from 'next/link'
import {
  Activity, ArrowUpRight, CalendarPlus, CalendarCheck, Check, CreditCard, House, KeyRound,
  LayoutDashboard, LockKeyhole, LogIn, Mail, Phone, ShieldCheck, UserCheck, UserMinus, UserPlus, UsersRound,
} from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { auditHref, defaultAuditFilters } from '@/lib/admin/audit-filters'
import { auditActionLabel } from '@/lib/admin/audit-log'
import { readStaff, type StaffRoleOption } from '@/lib/admin/staff-accounts'
import { staffPermissions } from '@/lib/admin/staff-permissions'
import { dateTimeText } from '@/lib/customer/reservation-options'
import { StaffActions } from './staff-forms'
import { StaffStatus } from './staff-table'

const moduleIcons = {
  Dashboard: LayoutDashboard, Reservations: CalendarCheck, Payments: CreditCard, Customers: UsersRound, Facilities: House,
}
const activityIcons: Record<string, typeof Activity> = {
  staff_account_created: UserPlus, auth_signed_in: LogIn, auth_password_reset: KeyRound, staff_password_reset_initiated: KeyRound,
  staff_account_enabled: UserCheck, staff_account_disabled: UserMinus, staff_account_role_updated: ShieldCheck,
}

export async function StaffDetail({ id, roles }: { id: bigint; roles: StaffRoleOption[] }) {
  const staff = await readStaff(id)
  if (!staff) return <p role="status" className="text-sm text-muted">This staff account is unavailable.</p>
  const activity = { ...defaultAuditFilters, actor: staff.id }
  const names = staff.name.trim().split(/\s+/)
  const initials = (names[0]?.[0] ?? '') + (names.length > 1 ? names.at(-1)?.[0] ?? '' : '')
  const facts = [
    { Icon: Mail, label: 'Email address', value: staff.email },
    { Icon: Phone, label: 'Contact number', value: staff.profile?.contactNumber || 'Not recorded' },
    { Icon: CalendarPlus, label: 'Account created', value: dateTimeText(staff.created), time: staff.created },
    { Icon: LogIn, label: 'Last sign-in', value: staff.lastSignIn ? dateTimeText(staff.lastSignIn) : 'Not recorded', time: staff.lastSignIn },
  ]
  const grants = staffPermissions.filter(item => staff.permissions.includes(item.view))
  return <>
    <header className="flex min-w-0 flex-wrap items-center gap-3 pe-10 pb-4 sm:gap-4 sm:pb-5">
      <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-forest text-xl font-bold text-ivory sm:size-16 sm:text-2xl">{initials.toUpperCase()}</span>
      <div className="min-w-0">
        <h2 className="text-xl leading-tight font-bold wrap-anywhere text-ink sm:text-2xl">{staff.name}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {staff.roles.length ? staff.roles.map(role => <span key={role.id} className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-sage px-2.5 py-1 text-xs font-semibold wrap-anywhere text-forest">
            <ShieldCheck size={14} className="shrink-0" aria-hidden />{role.name}
          </span>) : <span className="text-xs font-semibold text-muted">No assigned role</span>}
          <StaffStatus active={staff.active} />
          {staff.profile?.mustChangePassword && <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--status-amber-bg)] px-2.5 py-1 text-xs font-semibold text-[var(--status-amber-ink)]">
            <LockKeyhole size={14} className="shrink-0" aria-hidden />Password setup pending
          </span>}
        </div>
      </div>
    </header>
    <dl className="grid gap-x-5 gap-y-4 border-t border-line py-4 min-[520px]:grid-cols-2 sm:py-5">
      {facts.map(({ Icon, label, value, time }) => <div key={label} className="relative min-h-9 min-w-0 ps-12">
        <dt className="text-xs text-muted">
          <span aria-hidden className="absolute start-0 top-0 grid size-9 place-items-center rounded-field bg-sage/70 text-forest"><Icon size={17} /></span>
          {label}
        </dt>
        <dd className="mt-0.5 text-sm font-semibold wrap-anywhere">{time ? <time dateTime={time.toISOString()}>{value}</time> : value}</dd>
      </div>)}
    </dl>
    <StaffActions staff={staff} roles={roles} permissions={grants.length ? <ul className="grid gap-4 text-sm min-[520px]:grid-cols-2">
      {grants.map(({ module, actions }) => {
        const Icon = moduleIcons[module]
        const labels = ['View records', ...actions.filter(([key]) => staff.permissions.includes(key)).map(([, label]) => label)]
        return <li key={module} className="min-w-0">
          <h4 className="flex items-center gap-2 font-semibold text-forest"><Icon size={16} className="shrink-0" aria-hidden />{module}</h4>
          <ul className="mt-1.5 grid gap-1 ps-5">{labels.map(label => <li key={label} className="flex items-start gap-2">
            <Check size={15} className="mt-0.5 shrink-0 text-forest" aria-hidden />{label}
          </li>)}</ul>
        </li>
      })}
    </ul> : <p className="text-sm text-muted">No modules are assigned.</p>} />
    <section aria-labelledby="staff-activity-title" className="grid min-w-0 gap-2 border-t border-line pt-3 sm:pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="staff-activity-title" className="text-xs font-bold tracking-wide text-forest uppercase">Recent activity</h3>
        <Link href={auditHref(activity)} className="admin-text-action min-h-11!">View Activity <ArrowUpRight size={15} aria-hidden /></Link>
      </div>
      {staff.recent.length ? <ul className="divide-y divide-line text-sm">
        {staff.recent.map(event => {
          const Icon = activityIcons[event.action] ?? Activity
          return <li key={event.id}>
            <Link href={auditHref(activity, event.id)} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
              <span className="flex min-w-0 items-center gap-3 font-semibold wrap-anywhere hover:text-forest">
                <span className="grid size-9 shrink-0 place-items-center rounded-field bg-sage text-forest"><Icon size={17} aria-hidden /></span>
                {auditActionLabel(event.action)}
              </span>
              <time className="text-muted" dateTime={event.createdAt.toISOString()}>{dateTimeText(event.createdAt)}</time>
            </Link>
          </li>
        })}
      </ul> : <p className="text-sm text-muted">No activity has been recorded for this staff member.</p>}
    </section>
  </>
}

export function StaffDetailSkeleton() {
  return <div role="status" className="grid gap-4">
    <span className="sr-only">Loading staff details…</span>
    <div className="flex items-center gap-3"><Skeleton className="size-14 shrink-0 rounded-full" /><div className="grid flex-1 gap-2">
      <Skeleton className="h-5 w-2/3" /><Skeleton className="h-5 w-1/2 rounded-full" />
    </div></div>
    <div className="grid gap-4 border-t border-line py-4 min-[520px]:grid-cols-2">
      {Array.from({ length: 4 }, (_, index) => <div key={index} className="grid gap-2"><Skeleton className="h-3 w-24" />
        <Skeleton className="h-4 w-3/4" /></div>)}
    </div>
    <Skeleton className="h-24 w-full" /><Skeleton className="h-16 w-full" />
  </div>
}
