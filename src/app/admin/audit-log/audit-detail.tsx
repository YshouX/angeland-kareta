import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { auditModules } from '@/lib/admin/audit-filters'
import { loadAuditActivity } from '@/lib/admin/audit-log'
import { dateTimeText } from '@/lib/customer/reservation-options'
import { AuditResult, AuditRole } from './audit-table'

export async function AuditDetail({ id }: { id: bigint }) {
  const entry = await loadAuditActivity(id)
  if (!entry) return <p role="status" className="rounded-field border border-line bg-sage/40 p-3 text-sm">This activity is unavailable.</p>
  return <div className="grid min-w-0 gap-4 text-sm">
    <dl className="grid min-w-0 grid-cols-1 gap-3 rounded-panel border border-line bg-explore/40 p-4 min-[400px]:grid-cols-2">
      <div><dt className="font-semibold text-forest">Activity reference</dt><dd className="wrap-anywhere">AUD-{entry.id}</dd></div>
      <div><dt className="font-semibold text-forest">Date &amp; time</dt><dd><time dateTime={entry.at.toISOString()}>{dateTimeText(entry.at)}</time></dd></div>
      <div><dt className="font-semibold text-forest">Performed by</dt><dd className="wrap-anywhere">{entry.actor}</dd></div>
      <div><dt className="mb-1 font-semibold text-forest">Role</dt><dd><AuditRole role={entry.role} /></dd></div>
      <div><dt className="font-semibold text-forest">Action</dt><dd>{entry.action}</dd></div>
      <div><dt className="font-semibold text-forest">Module</dt><dd>{auditModules[entry.module]}</dd></div>
      <div><dt className="mb-1 font-semibold text-forest">Result</dt><dd><AuditResult result={entry.result} /></dd></div>
      {entry.reference && <div><dt className="font-semibold text-forest">Affected record</dt><dd className="wrap-anywhere">{entry.reference}</dd></div>}
    </dl>
    {entry.changes.changes.length > 0 && <section aria-label="Recorded changes" className="grid gap-2">
      <h3 className="text-base font-bold text-forest">Recorded changes</h3>
      <ul className="divide-y divide-line rounded-panel border border-line">
        {entry.changes.changes.map(change => <li key={change.field} className="grid min-w-0 gap-2 p-3">
          <strong>{change.field}</strong>
          <dl className="grid min-w-0 gap-2 sm:grid-cols-2">
            <div className="min-w-0 rounded-field bg-explore p-2.5"><dt className="text-xs font-semibold text-muted">Previous</dt>
              <dd className="mt-1 whitespace-pre-line wrap-anywhere">{change.before || '—'}</dd></div>
            <div className="min-w-0 rounded-field bg-sage/65 p-2.5"><dt className="text-xs font-semibold text-forest">Updated</dt>
              <dd className="mt-1 whitespace-pre-line wrap-anywhere">{change.after || '—'}</dd></div>
          </dl>
        </li>)}
      </ul>
    </section>}
    {entry.changes.notes.length > 0 && <dl className="grid gap-3 rounded-panel border border-line p-4">
      {entry.changes.notes.map(note => <div key={note.field}><dt className="font-semibold text-forest">{note.field}</dt>
        <dd className="whitespace-pre-line wrap-anywhere">{note.value}</dd></div>)}
    </dl>}
    {entry.links.length > 0 && <div className="flex flex-wrap gap-2">
      {entry.links.map(link => <Link key={link.href} href={link.href} className="admin-button min-h-11!">
        {link.label}<ArrowUpRight size={15} aria-hidden="true" />
      </Link>)}
    </div>}
  </div>
}

export function AuditDetailSkeleton() {
  return <div role="status" className="grid grid-cols-2 gap-4 rounded-panel border border-line p-4">
    <span className="sr-only">Loading activity details…</span>
    {[0, 1, 2, 3, 4, 5, 6, 7].map(index => <div key={index} className="grid gap-2">
      <Skeleton className="h-3 w-3/5" /><Skeleton className="h-4 w-4/5" />
    </div>)}
  </div>
}
