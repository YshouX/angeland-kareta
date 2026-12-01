import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireWorkspace } from '@/lib/admin/staff-auth'
import { staffPermissions } from '@/lib/admin/staff-permissions'
import type { SearchParams } from '@/lib/admin/report-filters'

export default async function StaffHome({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const actor = await requireWorkspace()
  if (actor.administrator) redirect('/admin')
  const { denied } = await searchParams
  const modules = staffPermissions.filter(section => actor.permissions.includes(section.view))
  const title = denied ? 'You don’t have access to that page' : modules.length ? 'Your assigned modules' : 'No modules assigned'
  return <section className="admin-card grid gap-3 p-5">
    <h2 className="text-lg font-bold text-forest">{title}</h2>
    {modules.length ? <div className="flex flex-wrap gap-2">
      {modules.map(module => <Link key={module.view} href={module.href} className="admin-button min-h-11!">{module.module}</Link>)}
    </div> : <p className="text-sm text-muted">An Administrator can assign modules to your role.</p>}
  </section>
}
