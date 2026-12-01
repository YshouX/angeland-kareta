import { Check, CircleAlert, CircleUserRound, Cpu, ShieldCheck, UserRoundCog } from 'lucide-react'
import { AdminDataTable } from '@/components/admin/data-table'
import { AdminRowAction } from '@/components/admin/row-action'
import { Skeleton } from '@/components/ui/skeleton'
import { auditHref, auditModules, auditResults, auditRoles, type AuditFilters } from '@/lib/admin/audit-filters'
import type { AuditRow } from '@/lib/admin/audit-log'
import { dateTimeText } from '@/lib/customer/reservation-options'

const columns = ['Date & time', 'Performed by', 'Role', 'Action', 'Module', 'Result', 'Details']
const roleIcons = { administrator: ShieldCheck, staff: UserRoundCog, customer: CircleUserRound, system: Cpu }

export function AuditRole({ role }: { role: AuditRow['role'] }) {
  if (!role || !Object.hasOwn(auditRoles, role)) return <span className="text-muted">Unverified</span>
  const Icon = roleIcons[role]
  return <span className="inline-flex items-center gap-1.5 rounded-full bg-sage px-2 py-1 text-xs font-semibold text-forest">
    <Icon aria-hidden="true" size={14} />{auditRoles[role]}
  </span>
}

export function AuditResult({ result }: { result: AuditRow['result'] }) {
  if (!result) return <span className="text-muted">Recorded</span>
  const Icon = result === 'successful' ? Check : CircleAlert
  return <span className={'inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold ' +
    (result === 'successful' ? 'bg-sage text-forest' : 'bg-error/10 text-error')}>
    <Icon aria-hidden="true" size={14} />{auditResults[result]}
  </span>
}

export function AuditTable({ rows, filters }: { rows: AuditRow[]; filters: AuditFilters }) {
  return <AdminDataTable labels={columns} caption="System activity" actionLabel="Details" rows={rows.map(row => ({ id: row.id, cells: [
    <time key="time" dateTime={row.at.toISOString()} className="font-semibold text-forest">{dateTimeText(row.at)}</time>,
    <span key="actor" className="wrap-anywhere">{row.actor}</span>, <AuditRole key="role" role={row.role} />,
    <div key="action" className="grid min-w-0 gap-0.5 wrap-anywhere"><span className="font-semibold">{row.action}</span>
      {row.reference && <span className="text-xs text-muted">{row.reference}</span>}</div>,
    auditModules[row.module], <AuditResult key="result" result={row.result} />,
    <AdminRowAction key="details" href={auditHref(filters, row.id)} scroll={false} prefetch={false} label={`View Details for AUD-${row.id}`} />,
  ] }))} />
}

export function AuditSkeleton() {
  return <AdminDataTable labels={columns} caption="System activity" skeleton="audit-log" actionLabel="Details" rows={[0, 1, 2, 3].map(id => ({
    id: String(id), cells: columns.map(label => <Skeleton key={label} className={label === 'Details' ? 'admin-row-action-skeleton' :
      label === 'Role' || label === 'Result' ? 'h-6 w-20 max-w-full rounded-full' : 'h-4 w-4/5'} />),
  }))} />
}
