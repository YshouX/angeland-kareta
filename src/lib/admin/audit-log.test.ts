import { describe, expect, it } from 'vitest'
import { auditDetails } from './audit-details'
import { auditDateWindow, auditHref, readAuditFilters } from './audit-filters'

describe('Audit Log filters', () => {
  it('includes the last seven Philippine calendar days through the end of today', () => {
    const window = auditDateWindow(readAuditFilters({ range: 'week' }), '2026-11-24')
    expect(window?.start.toISOString()).toBe('2026-11-17T16:00:00.000Z')
    expect(window?.end.toISOString()).toBe('2026-11-24T16:00:00.000Z')
  })

  it('rejects invalid filters and encodes a record reference as literal text', () => {
    expect(readAuditFilters({ role: 'constructor', module: 'invented', result: 'unknown', page: '0',
      range: 'custom', from: '2026-11-24', to: '2026-11-23' }))
      .toMatchObject({ role: '', module: '', result: '', page: 1, range: '', from: '', to: '' })
    const href = auditHref(readAuditFilters({ page: '3', q: 'RA-7/A&B', role: 'staff' }), '2')
    expect(href).toBe('/admin/audit-log?q=RA-7%2FA%26B&role=staff&page=3&activity=2')
  })
})

describe('Audit Log details', () => {
  it('compares real rates and suppresses credential data nested in old events', () => {
    expect(auditDetails('facility_updated', 'tblfacilities', {
      before: { status: 'active', password_hash: 'private-value' },
      after: { status: 'maintenance', access_token: 'private-value' },
      rates: [{ unit: 'day_tour', before: '1500.00', after: '1800.00' }],
      session_token: 'private-value',
    })).toEqual({ notes: [], changes: [
      { field: 'Operational status', before: 'Active', after: 'Maintenance' },
      { field: 'Day Tour rate', before: '₱1,500.00', after: '₱1,800.00' },
    ] })
  })

  it('displays review changes but redacts credential-like content inside a free-text reason', () => {
    expect(auditDetails('payment_proof_rejected', 'tblpayments', {
      before: { status: 'pending' },
      after: { status: 'rejected' },
      reason: 'session_token=private-value',
    })).toEqual({ changes: [{ field: 'Payment status', before: 'Pending', after: 'Rejected' }],
      notes: [{ field: 'Reason', value: 'Redacted' }] })
  })
})
