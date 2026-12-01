import { describe, expect, it } from 'vitest'
import { normalizeStaffPermissions, protectedStaffRole, staffHome, staffLanding } from './staff-permissions'
import { readStaffFilters, staffHref } from './staff-filters'
import { auditHref, readAuditFilters } from './audit-filters'

describe('staff permissions', () => {
  it('round-trips known grants and refuses admin and actions without matching view access', () => {
    expect(normalizeStaffPermissions(['payments.cash', 'admin', 'reservations.view', 'reservations.decide', 'reservations.view']))
      .toEqual(['reservations.view', 'reservations.decide'])
    expect(protectedStaffRole('  Administrator  ')).toBe(true)
    expect(staffLanding(['payments.view'])).toBe('/admin/payment-reviews')
    expect(staffLanding([])).toBe(staffHome)
  })

  it('keeps an exact audit actor ID and safely encodes staff filters', () => {
    expect(auditHref(readAuditFilters({ actor: '37' }))).toBe('/admin/audit-log?actor=37')
    expect(auditHref(readAuditFilters({ actor: '-5' }))).toBe('/admin/audit-log')
    expect(staffHref(readStaffFilters({ q: 'A&J', role: '43', page: '2', status: 'disabled' })))
      .toBe('/admin/staff-management?q=A%26J&status=disabled&role=43&page=2')
  })
})
