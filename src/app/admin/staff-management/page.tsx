import type { Metadata } from 'next'
import { websitePageTitle } from '@/lib/public-website'
import { Suspense } from 'react'
import Link from 'next/link'
import { Pencil, ShieldCheck, Users, UserRoundPlus, UserRoundCog } from 'lucide-react'
import { AdminDetailDialog } from '@/components/admin/detail-dialog'
import { AdminPagination } from '@/components/admin/data-table'
import { adminSectionTab } from '@/components/admin/reservation-navigation'
import { ReservationEmpty, ReservationPanel } from '@/components/admin/reservation-workspace'
import { StaffUpdates } from '@/components/admin/staff-updates'
import { requireAdministrator } from '@/lib/admin/auth'
import type { SearchParams } from '@/lib/admin/report-filters'
import { listStaff, listStaffRoles, type StaffRoleOption } from '@/lib/admin/staff-accounts'
import { allStaff, readStaffFilters, staffHref } from '@/lib/admin/staff-filters'
import { staffPermissions } from '@/lib/admin/staff-permissions'
import { facilityId } from '@/lib/customer/facility-options'
import { RoleEditor } from './role-editor'
import { StaffControls } from './staff-controls'
import { StaffDetail, StaffDetailSkeleton } from './staff-detail'
import { AddStaffForm } from './staff-forms'
import { StaffTable } from './staff-table'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Staff Management') }
}
const rolesPath = '/admin/staff-management?tab=roles'

function RoleList({ roles }: { roles: StaffRoleOption[] }) {
  return <ReservationPanel>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4 sm:p-6">
      <div>
        <h2 id="staff-roles-title" tabIndex={-1} className="text-xl font-bold text-forest">Staff roles</h2>
        <p className="text-sm text-muted">{roles.length} {roles.length === 1 ? 'role' : 'roles'}</p>
      </div>
      <Link id="staff-add-role-trigger" href={rolesPath + '&create=1'} prefetch={false} scroll={false} className="admin-button admin-primary min-h-11!"><ShieldCheck size={17} aria-hidden />Add Role</Link>
    </div>
    {roles.length ? <ul className="divide-y divide-line px-4 sm:px-6">
      {roles.map(role => <li key={role.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
        <div className="min-w-0">
          <h3 className="font-bold wrap-anywhere text-forest">{role.name}</h3>
          {role.description && <p className="mt-0.5 text-sm wrap-anywhere">{role.description}</p>}
          <p className="mt-0.5 text-sm text-muted">{role.assignments} assigned · {staffPermissions
            .filter(({ view }) => role.permissions.includes(view)).map(item => item.module).join(', ') || 'No modules'}</p>
        </div>
        <Link id={'staff-edit-role-trigger-' + role.id} href={rolesPath + '&edit=' + role.id} scroll={false} prefetch={false} className="admin-button min-h-11!"
          aria-label={`Edit permissions for ${role.name}`}><Pencil size={15} aria-hidden /> Edit Permissions</Link>
      </li>)}
    </ul> : <ReservationEmpty Icon={ShieldCheck} title="No staff roles yet" description="Create a role and choose which records and actions it can access." />}
  </ReservationPanel>
}

export default async function StaffManagementPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireAdministrator()
  const params = await searchParams
  const tab = params.tab === 'roles' ? 'roles' : 'staff'
  const filters = readStaffFilters(params)
  const [roles, staff] = await Promise.all([listStaffRoles(), tab === 'staff' ? listStaff(filters) : null])
  const current = { ...filters, page: staff?.page ?? 1 }
  const id = tab === 'staff' ? facilityId(params.staff) : undefined
  const add = tab === 'staff' && params.add === '1'
  const newRole = tab === 'roles' && params.create === '1'
  const roleId = tab === 'roles' ? facilityId(params.edit)?.toString() : undefined
  const role = roles.find(item => item.id === roleId)
  const list = staffHref(current)
  const filterQuery = list.includes('?') ? list.slice(list.indexOf('?') + 1) : ''
  const filtered = filters.q || filters.status || filters.role
  return <div className="grid w-full min-w-0 gap-4 sm:gap-6">
    <StaffUpdates management />
    <nav className="flex flex-wrap gap-2 border-b border-line" aria-label="Staff management sections">
      <Link href={staffHref(allStaff)} aria-current={tab === 'staff' ? 'page' : undefined} className={adminSectionTab}>
        <UserRoundCog size={17} aria-hidden />Staff Accounts</Link>
      <Link href={rolesPath} aria-current={tab === 'roles' ? 'page' : undefined} className={adminSectionTab}>
        <ShieldCheck size={17} aria-hidden />Roles &amp; Permissions</Link>
    </nav>
    {staff && <ReservationPanel>
      <StaffControls filters={current} count={staff.count} roles={roles}>
        {staff.rows.length ? <StaffTable rows={staff.rows} filters={current} /> :
          <ReservationEmpty Icon={filtered ? Users : UserRoundPlus} title={filtered ? 'No staff match these filters' : 'No staff accounts yet'}
            description={filtered ? 'Try a different search or clear the filters.' : 'Add a staff member and assign a role to give them access.'} />}
        <AdminPagination page={staff.page} pages={staff.pages} label="Staff pages" href={page => staffHref({ ...current, page })} />
      </StaffControls>
    </ReservationPanel>}
    {tab === 'roles' && <RoleList roles={roles} />}
    {add && <AdminDetailDialog close={list} title="Add staff" description="Create a staff account and assign its initial role." focusId="staff-results-title"
      className="gap-4 border-line p-4 shadow-dialog sm:max-w-[42rem] sm:p-6"
      icon={<span className="grid size-10 shrink-0 place-items-center rounded-field bg-sage text-forest"><UserRoundPlus size={21} aria-hidden /></span>}>
      <AddStaffForm roles={roles} close={list} view={filterQuery} />
    </AdminDetailDialog>}
    {id && !add && <AdminDetailDialog key={String(id)} close={list} title="Staff details" description="Manage this account and review recent activity." focusId="staff-results-title"
      className="gap-0 border-line p-4 shadow-dialog sm:max-w-[50rem] sm:p-7" hideHeader>
      <Suspense fallback={<StaffDetailSkeleton />}><StaffDetail id={id} roles={roles} /></Suspense>
    </AdminDetailDialog>}
    {newRole || role ? <RoleEditor key={newRole ? 'new' : roleId} role={newRole ? undefined : role} close={rolesPath} />
      : roleId && <AdminDetailDialog close={rolesPath} title="Edit role permissions"
        description="Use the module checkboxes to grant only the access staff need." focusId="staff-roles-title">
        <p className="text-sm text-muted">This staff role is unavailable.</p>
      </AdminDetailDialog>}
  </div>
}
