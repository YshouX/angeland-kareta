import { Prisma } from '@/generated/prisma/client'
import { customerDb } from '@/lib/customer/db'
import { facilityId } from '@/lib/customer/facility-options'
import { normalizeEmail, passwordHash } from '@/lib/customer/identity'
import { staffProvider } from './staff-auth'
import { validStaffPassword } from './staff-password'
import type { StaffFilters } from './staff-filters'
import { normalizeStaffPermissions, protectedStaffRole, staffRoleUndoMs } from './staff-permissions'
import { requireAdministrator } from './auth'

const staffOnly = { authAccounts: { none: { provider: 'reserba-credentials' } } } satisfies Prisma.UserWhereInput
const selectRoles = { id: true, role: { select: { id: true, roleName: true, permissions: true } } } satisfies Prisma.StaffRoleSelect
const staffSelect = {
  id: true, email: true, accountStatus: true, createdAt: true, updatedAt: true, displayName: true,
  staffProfile: { select: { firstName: true, middleName: true, lastName: true, suffix: true,
    contactNumber: true, staffStatus: true, mustChangePassword: true } },
  staffRoles: { select: selectRoles, orderBy: { roleId: 'asc' } },
  auditLogs: { where: { action: 'auth_signed_in', actorRole: 'staff' }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 1, select: { createdAt: true } },
} satisfies Prisma.UserSelect

export async function listStaffRoles() {
  await requireAdministrator()
  const rows = await customerDb().role.findMany({ orderBy: [{ roleName: 'asc' }, { id: 'asc' }], select: {
    id: true, roleName: true, description: true, permissions: true, _count: { select: { staffRoles: true } },
  } })
  return rows.filter(role => !protectedStaffRole(role.roleName)).map(role => ({
    id: String(role.id), name: role.roleName, description: role.description ?? '',
    permissions: normalizeStaffPermissions(role.permissions), assignments: role._count.staffRoles,
  }))
}

export type StaffRoleOption = Awaited<ReturnType<typeof listStaffRoles>>[number]

export function staffIsActive(account: { accountStatus: string; staffProfile: { staffStatus: string } | null }) {
  return account.accountStatus === 'active' && account.staffProfile?.staffStatus === 'active'
}

function presentStaff(row: Prisma.UserGetPayload<{ select: typeof staffSelect }>) {
  const profile = row.staffProfile
  return { id: String(row.id), name: row.displayName?.trim() || row.email, email: row.email, active: staffIsActive(row),
    created: row.createdAt, lastSignIn: row.auditLogs[0]?.createdAt ?? null, revision: row.updatedAt.toISOString(), profile,
    roles: row.staffRoles.filter(({ role }) => !protectedStaffRole(role.roleName)).map(({ role }) => ({ id: String(role.id), name: role.roleName })),
    permissions: normalizeStaffPermissions(row.staffRoles.flatMap(({ role }) => protectedStaffRole(role.roleName) ? [] : normalizeStaffPermissions(role.permissions))),
  }
}

export async function listStaff(filters: StaffFilters) {
  await requireAdministrator()
  const db = customerDb()
  const active: Prisma.UserWhereInput = { accountStatus: 'active', staffProfile: { is: { staffStatus: 'active' } } }
  const role = facilityId(filters.role)
  // Escape PostgreSQL LIKE metacharacters for literal name and email search.
  const q = filters.q.replace(/[\\%_]/g, '\\$&')
  return db.$transaction(async tx => {
    const protectedRoles = await tx.$queryRaw<{ id: bigint }[]>`SELECT id FROM public.tblroles WHERE lower(btrim(role_name)) IN ('admin','administrator')`
    const where: Prisma.UserWhereInput = { ...staffOnly, staffProfile: { isNot: null },
      staffRoles: { none: { roleId: { in: protectedRoles.map(item => item.id) } } }, AND: [
        ...(filters.status === 'active' ? [active] : filters.status === 'disabled' ? [{ NOT: active }] : []),
        ...(role ? [{ staffRoles: { some: { roleId: role } } }] : []),
        ...(q ? [{ OR: [{ displayName: { contains: q, mode: 'insensitive' as const } }, { email: { contains: q, mode: 'insensitive' as const } }] }] : []),
      ] }
    const count = await tx.user.count({ where })
    const take = 15
    const pages = Math.max(1, Math.ceil(count / take))
    const page = Math.min(filters.page, pages)
    const rows = await tx.user.findMany({ where, select: staffSelect, take, skip: (page - 1) * take,
      orderBy: [{ displayName: 'asc' }, { id: 'asc' }] })
    return { rows: rows.map(presentStaff), count, page, pages }
  }, { isolationLevel: 'RepeatableRead' })
}

export async function readStaff(id: bigint) {
  await requireAdministrator()
  const db = customerDb()
  const row = await db.user.findFirst({ where: { ...staffOnly, id, staffProfile: { isNot: null } }, select: staffSelect })
  if (!row || row.staffRoles.some(({ role }) => protectedStaffRole(role.roleName))) return null
  const recent = await db.auditLog.findMany({ where: { OR: [
    { userId: id }, { entityName: 'tblstaff_profiles', recordId: String(id) },
  ] }, take: 4,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: { id: true, action: true, createdAt: true } })
  return { ...presentStaff(row), recent: recent.map(event => ({ ...event, id: String(event.id) })) }
}

export class StaffInputError extends Error {}
type Tx = Prisma.TransactionClient
const conflict = 'This staff record changed. Close it and reopen the latest details.'
const temporaryPasswordExpiresAt = () => new Date(Date.now() + 24 * 3_600_000)

async function checkEmail(tx: Tx, email: string, id?: bigint) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${email},0))`
  if (await tx.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' }, ...(id && { id: { not: id } }) }, select: { id: true } })) {
    throw new StaffInputError('That email is already registered.')
  }
}

async function chosenRole(tx: Tx, id: bigint | undefined, editing = false) {
  if (!id) throw new StaffInputError('Select an existing staff role.')
  const [role] = await tx.$queryRaw<{ id: bigint; role_name: string }[]>`
    SELECT id,role_name FROM public.tblroles WHERE id=${id} ${editing ? Prisma.sql`FOR UPDATE` : Prisma.sql`FOR SHARE`}`
  if (!role || protectedStaffRole(role.role_name)) throw new StaffInputError('Select an existing staff role.')
  return role
}

async function writeAudit(tx: Tx, actor: bigint, action: string, entityName: string, id: bigint, details?: Prisma.InputJsonObject) {
  await tx.auditLog.createMany({ data: { userId: actor, action, entityName, recordId: String(id), details } })
}

function profileValues(form: FormData) {
  function value(field: string, limit: number, label: string, required = false) {
    const raw = form.get(field)
    const clean = typeof raw === 'string' ? raw.trim() : ''
    if ((required && !clean) || clean.length > limit || /[\u0000-\u001f\u007f]/.test(clean)) throw new StaffInputError('Check the ' + label + ' field.')
    return clean || null
  }
  const profile = {
    firstName: value('firstName', 100, 'first name', true), middleName: value('middleName', 100, 'middle name'),
    lastName: value('lastName', 100, 'last name', true), suffix: value('suffix', 20, 'suffix'),
    contactNumber: value('contactNumber', 30, 'contact number'),
  }
  if (profile.contactNumber && (!/^\+?[0-9( )-]+$/.test(profile.contactNumber) || profile.contactNumber.replace(/\D/g, '').length < 7)) {
    throw new StaffInputError('Enter a valid contact number.')
  }
  const email = normalizeEmail(form.get('email'))
  if (!email) throw new StaffInputError('Enter a valid email address.')
  const name = [profile.firstName, profile.middleName, profile.lastName, profile.suffix].filter(Boolean).join(' ')
  if (name.length > 200) throw new StaffInputError('Keep the full name at 200 characters or fewer.')
  return { profile, email, name }
}

export async function createStaff(actor: bigint, form: FormData) {
  const { profile, email, name } = profileValues(form)
  const password = form.get('password')
  if (!validStaffPassword(password)) throw new StaffInputError('Use a temporary password with at least 14 characters.')
  const hash = await passwordHash(password)
  return customerDb().$transaction(async tx => {
    await tx.$queryRaw`SELECT 1 FROM public.angeland_require_admin(${actor})`
    const role = await chosenRole(tx, facilityId(form.get('role')))
    await checkEmail(tx, email)
    const user = await tx.user.create({ data: { email, displayName: name }, select: { id: true } })
    await tx.staffProfile.create({ data: { userId: user.id, ...profile, mustChangePassword: true, temporaryPasswordExpiresAt: temporaryPasswordExpiresAt() }, select: { id: true } })
    await tx.staffRole.create({ data: { userId: user.id, roleId: role.id, assignedBy: actor }, select: { id: true } })
    await tx.authAccount.create({ data: { userId: user.id, provider: staffProvider, providerAccountId: String(user.id), passwordHash: hash }, select: { id: true } })
    await writeAudit(tx, actor, 'staff_account_created', 'tblstaff_profiles', user.id)
    return String(user.id)
  })
}

export async function changeStaff(actor: bigint, id: bigint, command: 'edit' | 'role' | 'enable' | 'disable' | 'reset', form: FormData) {
  const input = command === 'edit' ? profileValues(form) : null
  const password = form.get('password')
  if (command === 'reset' && !validStaffPassword(password)) throw new StaffInputError('Use a temporary password with at least 14 characters.')
  const hash = command === 'reset' && typeof password === 'string' ? await passwordHash(password) : null
  await customerDb().$transaction(async tx => {
    await tx.$queryRaw`SELECT 1 FROM public.angeland_require_admin(${actor})`
    const [lock] = await tx.$queryRaw<{ id: bigint }[]>`
      SELECT u.id FROM public.tblusers u JOIN public.tblstaff_profiles sp ON sp.user_id=u.id
      WHERE u.id=${id} AND NOT EXISTS (SELECT 1 FROM public.tblstaff_roles a JOIN public.tblroles r ON r.id=a.role_id
        WHERE a.user_id=u.id AND lower(btrim(r.role_name)) IN ('admin','administrator')) FOR UPDATE OF u, sp`
    const before = lock && await tx.user.findFirst({ where: { ...staffOnly, id }, select: staffSelect })
    if (!before || id === actor) throw new StaffInputError('This staff account is unavailable.')
    if (before.updatedAt.toISOString() !== form.get('revision')) throw new StaffInputError(conflict)
    const initial = staffIsActive(before)
    const revoke = () => tx.userSession.deleteMany({ where: { userId: id } })
    const updatedAt = new Date(Math.max(Date.now(), +before.updatedAt + 1))
    if (input) {
      const emailChanged = before.email !== input.email
      await checkEmail(tx, input.email, id)
      await tx.user.update({ where: { id }, data: { email: input.email, displayName: input.name, updatedAt,
        ...(emailChanged && { emailVerified: false }) }, select: { id: true } })
      await tx.staffProfile.update({ where: { userId: id }, data: input.profile, select: { id: true } })
      if (emailChanged) await revoke()
      const fields = Object.entries(input.profile).filter(([key, value]) => before.staffProfile?.[key as keyof typeof input.profile] !== value)
        .map(([key]) => key)
      if (emailChanged) fields.push('email')
      if (fields.length || before.displayName !== input.name) await writeAudit(tx, actor, 'staff_profile_updated', 'tblstaff_profiles', id, { fields })
    } else if (command === 'role') {
      const next = await chosenRole(tx, facilityId(form.get('role')))
      if (before.staffRoles.length === 1 && before.staffRoles[0].role.id === next.id) return
      const existing = before.staffRoles.find(item => item.role.id === next.id) ?? before.staffRoles[0]
      if (existing) {
        await tx.staffRole.deleteMany({ where: { userId: id, id: { not: existing.id } } })
        if (existing.role.id !== next.id) await tx.staffRole.update({ where: { id: existing.id },
          data: { roleId: next.id, assignedAt: updatedAt, assignedBy: actor }, select: { id: true } })
      } else await tx.staffRole.create({ data: { userId: id, roleId: next.id, assignedBy: actor }, select: { id: true } })
      await tx.user.update({ where: { id }, data: { updatedAt }, select: { id: true } })
      await writeAudit(tx, actor, 'staff_account_role_updated', 'tblstaff_profiles', id, {
        before: { role: before.staffRoles.map(item => item.role.roleName).join(', ') }, after: { role: next.role_name },
      })
    } else if (hash) {
      const credentials = await tx.authAccount.updateMany({ where: { userId: id, provider: staffProvider }, data: { passwordHash: hash } })
      if (!credentials.count) await tx.authAccount.create({
        data: { userId: id, provider: staffProvider, providerAccountId: String(id), passwordHash: hash }, select: { id: true },
      })
      await tx.staffProfile.update({ where: { userId: id }, data: { mustChangePassword: true, temporaryPasswordExpiresAt: temporaryPasswordExpiresAt() }, select: { id: true } })
      await tx.user.update({ where: { id }, data: { updatedAt }, select: { id: true } })
      await revoke()
      await writeAudit(tx, actor, 'staff_password_reset_initiated', 'tblstaff_profiles', id)
    } else {
      const enabled = command === 'enable'
      if (enabled === initial) return
      const status = enabled ? 'active' : 'inactive'
      await tx.user.update({ where: { id }, data: { accountStatus: status, updatedAt }, select: { id: true } })
      await tx.staffProfile.update({ where: { userId: id }, data: { staffStatus: status }, select: { id: true } })
      await revoke()
      await writeAudit(tx, actor, enabled ? 'staff_account_enabled' : 'staff_account_disabled', 'tblstaff_profiles', id, {
        before: { status: initial ? 'active' : 'disabled' }, after: { status: enabled ? 'active' : 'disabled' },
      })
    }
  })
}

async function lockRoleName(tx: Tx, name: string) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended('staff-role:' || lower(${name}::text),0))`
}

async function roleNameTaken(tx: Tx, name: string, id?: bigint) {
  return tx.role.findFirst({ where: { roleName: { equals: name, mode: 'insensitive' }, ...(id && { id: { not: id } }) }, select: { id: true } })
}

type SavedStaffRole = { name: string; undo?: { auditId: string; expiresAt: number } }

export async function saveStaffRole(actor: bigint, id: bigint | null, form: FormData): Promise<SavedStaffRole> {
  const name = String(form.get('name') ?? '').trim()
  const description = String(form.get('description') ?? '').trim()
  if (!name || name.length > 80 || protectedStaffRole(name) || description.length > 240 || /[\u0000-\u001f\u007f]/.test(name + description)) {
    throw new StaffInputError('Enter a staff role name and an optional description of up to 240 characters.')
  }
  const requested = form.getAll('permission')
  const permissions = normalizeStaffPermissions(requested)
  if (permissions.length !== new Set(requested).size) throw new StaffInputError('Select module access before selecting its actions.')
  return customerDb().$transaction(async tx => {
    await tx.$queryRaw`SELECT 1 FROM public.angeland_require_admin(${actor})`
    await lockRoleName(tx, name)
    const existing = id ? await chosenRole(tx, id, true) : null
    const before = id && await tx.role.findUnique({ where: { id }, select: { roleName: true, description: true, permissions: true } })
    if (before && JSON.stringify([before.roleName, before.description ?? '', normalizeStaffPermissions(before.permissions)]) !== form.get('revision')) {
      throw new StaffInputError('This role changed. Reopen it and try again.')
    }
    if (existing && before && before.roleName === name && (before.description ?? '') === description &&
      JSON.stringify(normalizeStaffPermissions(before.permissions)) === JSON.stringify(permissions)) return { name }
    if (await roleNameTaken(tx, name, id ?? undefined)) {
      throw new StaffInputError('A role already uses that name.')
    }
    const data = { roleName: name, description: description || null, permissions }
    const role = existing ? await tx.role.update({ where: { id: existing.id }, data, select: { id: true } }) :
      await tx.role.create({ data, select: { id: true } })
    const after = { name, description: data.description, permissions }
    if (!before) {
      await writeAudit(tx, actor, 'staff_role_created', 'tblroles', role.id, { after })
      return { name }
    }

    // Tie undo to this row version, including subsequent edits that end with identical values.
    const [version] = await tx.$queryRaw<{ revision: string; recordedAt: Date }[]>`
      SELECT xmin::text AS revision, clock_timestamp() AS "recordedAt" FROM public.tblroles WHERE id = ${role.id}`
    const audit = await tx.auditLog.create({ data: {
      userId: actor, action: 'staff_role_permissions_updated', entityName: 'tblroles', recordId: String(role.id),
      createdAt: version.recordedAt, details: {
        before: { name: before.roleName, description: before.description, permissions: before.permissions },
        after, role_revision: version.revision,
      },
    }, select: { id: true } })
    return { name, undo: { auditId: String(audit.id), expiresAt: +version.recordedAt + staffRoleUndoMs } }
  })
}

export async function restoreStaffRole(actor: bigint, id: bigint, auditId: bigint) {
  return customerDb().$transaction(async tx => {
    await tx.$queryRaw`SELECT 1 FROM public.angeland_require_admin(${actor})`
    const [snapshot] = await tx.$queryRaw<{
      name: string; description: string | null; permissions: string[]; revision: string; recordedAt: Date
    }[]>`
      SELECT details #>> '{before,name}' AS name, details #>> '{before,description}' AS description,
        ARRAY(SELECT jsonb_array_elements_text(details #> '{before,permissions}')) AS permissions,
        details->>'role_revision' AS revision, created_at AS "recordedAt"
      FROM public.tblaudit_logs WHERE id = ${auditId} AND user_id = ${actor} AND record_id = ${String(id)}
        AND entity_name = 'tblroles' AND action = 'staff_role_permissions_updated'
        AND details->>'role_revision' IS NOT NULL`
    if (!snapshot || protectedStaffRole(snapshot.name)) throw new StaffInputError('This role update is unavailable to undo.')

    await lockRoleName(tx, snapshot.name)
    const [current] = await tx.$queryRaw<{
      name: string; description: string | null; permissions: string[]; revision: string
    }[]>`
      SELECT role_name AS name, description, permissions, xmin::text AS revision
      FROM public.tblroles WHERE id = ${id} FOR UPDATE`
    if (!current || protectedStaffRole(current.name) || current.revision !== snapshot.revision) {
      throw new StaffInputError('This role has changed since that update. No changes were undone.')
    }
    if (await roleNameTaken(tx, snapshot.name, id)) throw new StaffInputError('The previous role name is already in use.')

    const [restored] = await tx.$queryRaw<{ id: bigint }[]>`
      UPDATE public.tblroles SET role_name = ${snapshot.name}, description = ${snapshot.description},
        permissions = ${snapshot.permissions}::text[]
      WHERE id = ${id} AND clock_timestamp() < ${new Date(+snapshot.recordedAt + staffRoleUndoMs)}::timestamptz
      RETURNING id`
    if (!restored) throw new StaffInputError('The 10-second undo window has expired.')
    await writeAudit(tx, actor, 'staff_role_permissions_undone', 'tblroles', id, {
      before: { name: current.name, description: current.description, permissions: current.permissions },
      after: { name: snapshot.name, description: snapshot.description, permissions: snapshot.permissions },
      undo_of: String(auditId),
    })
    return { name: snapshot.name }
  })
}
