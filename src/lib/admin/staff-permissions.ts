export const staffPermissions = [
  { module: 'Dashboard', view: 'dashboard.view', actions: [], href: '/admin' },
  { module: 'Reservations', view: 'reservations.view', actions: [
    ['reservations.create', 'Create walk-in reservations'],
    ['reservations.decide', 'Confirm or reject bookings'],
    ['reservations.requests', 'Review changes, cancellations, and extensions'],
  ], href: '/admin/reservations' },
  { module: 'Payments', view: 'payments.view', actions: [
    ['payments.cash', 'Record cash payments'],
    ['payments.review', 'Approve or reject submitted payment proofs'],
  ], href: '/admin/payment-reviews' },
  { module: 'Customers', view: 'customers.view', actions: [], href: '/admin/customers' },
  { module: 'Facilities', view: 'facilities.view', actions: [
    ['facilities.edit', 'Create facilities and edit details, rates, and operational status'],
  ], href: '/admin/facilities' },
] as const

type Section = typeof staffPermissions[number]
export type StaffPermission = Section['view'] | Section['actions'][number][0]
export const staffHome = '/admin/staff-home'
export const staffRoleUndoMs = 10_000

export function normalizeStaffPermissions(values: readonly unknown[]): StaffPermission[] {
  return staffPermissions.flatMap(({ view, actions }) => values.includes(view)
    ? [view, ...actions.filter(([key]) => values.includes(key)).map(([key]) => key)] : [])
}

export const staffLanding = (permissions: StaffPermission[]) =>
  staffPermissions.find(({ view }) => permissions.includes(view))?.href ?? staffHome

export const protectedStaffRole = (name: string) => /^(admin|administrator)$/i.test(name.trim())
