import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadCustomerAccount, saveCustomerProfile } from './account'
import { parseProfile, validateProfile } from './profile'

const database = vi.hoisted(() => ({
  customer: { findFirst: vi.fn(), findUniqueOrThrow: vi.fn(), updateMany: vi.fn() },
  location: { findFirst: vi.fn() }, user: { update: vi.fn() }, auditLog: { createMany: vi.fn() }, $queryRaw: vi.fn(),
}))
vi.mock('./db', () => ({ customerDb: () => ({ ...database, $transaction: (work: (db: typeof database) => unknown) => work(database) }) }))

const identity = { customerId: '5', userId: '8' }
const signedProfile = { firstName: ' New ', middleName: '', lastName: 'Customer', suffix: '', contactNumber: '09171234567',
  dateOfBirth: '1995-05-20', originLocation: '42' }
beforeEach(() => vi.resetAllMocks())

describe('profile validation', () => {
  it.each(['', '0', 'Cebu City', '9223372036854775808'])('rejects invalid origin ID %j', originLocation => {
    expect(validateProfile({ ...signedProfile, originLocation }).errors).toEqual({
      originLocation: 'Select your city or municipality.',
    })
  })

  it('shares registration rules and reports invalid fields separately', () => {
    const invalid = { ...signedProfile, firstName: ' ', contactNumber: '123', dateOfBirth: '2025-02-31' }
    expect(validateProfile(invalid).errors).toEqual({
      firstName: 'Enter your first name.', contactNumber: 'Enter a valid contact number.', dateOfBirth: 'Enter a valid date of birth.',
    })
    expect(parseProfile(invalid)).toBeNull()
    expect(parseProfile(signedProfile)).toMatchObject({ firstName: 'New', middleName: '', suffix: '' })
  })
})

describe('customer account storage', () => {
  it('loads a profile only for both IDs from the session and selects no credential data', async () => {
    database.customer.findFirst.mockResolvedValue(null)
    await expect(loadCustomerAccount(identity)).resolves.toBeNull()
    const { where, select } = database.customer.findFirst.mock.calls[0][0]
    expect(where).toEqual({ id: BigInt(5), userId: BigInt(8) })
    expect(select.user.select.authAccounts.select).toEqual({ provider: true })
  })

  it('updates only editable profile fields and stores cleared optional fields as null', async () => {
    database.$queryRaw.mockResolvedValue([{ id: BigInt(5) }])
    database.customer.findUniqueOrThrow.mockResolvedValue({
      firstName: 'Old', middleName: 'Middle', lastName: 'Customer', suffix: null,
      contactNumber: '09171234567', dateOfBirth: new Date('1995-05-20T00:00:00Z'), originLocationId: BigInt(42),
    })
    database.customer.updateMany.mockResolvedValue({ count: 1 })
    const result = await saveCustomerProfile(identity, {
      ...signedProfile, customerId: '77', userId: '77', email: 'other@example.test', emailVerified: false, role: 'admin', passwordHash: 'secret',
    })
    expect(result).toEqual({ saved: true })
    const { where, data } = database.customer.updateMany.mock.calls[0][0]
    expect(where).toEqual({ id: BigInt(5), userId: BigInt(8) })
    expect(data).toEqual({
      firstName: 'New', middleName: null, lastName: 'Customer', suffix: null, contactNumber: '09171234567',
      dateOfBirth: new Date('1995-05-20T00:00:00Z'), originLocationId: BigInt(42), updatedAt: expect.any(Date),
    })
    expect(database.location.findFirst).not.toHaveBeenCalled()
    expect(database.user.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: BigInt(8) }, data: { displayName: 'New Customer', updatedAt: expect.any(Date) },
    }))
    expect(database.auditLog.createMany).toHaveBeenCalledExactlyOnceWith({
      data: { userId: BigInt(8), action: 'customer_profile_updated', entityName: 'tblcustomers', recordId: '5',
        details: { fields: ['firstName', 'middleName'] } },
    })
  })

  it('rejects a new location ID absent from the selectable catalog', async () => {
    database.$queryRaw.mockResolvedValue([{ id: BigInt(5) }])
    database.customer.findUniqueOrThrow.mockResolvedValue({ originLocationId: BigInt(41) })
    database.location.findFirst.mockResolvedValue(null)
    await expect(saveCustomerProfile(identity, signedProfile)).resolves.toMatchObject({ errors: { originLocation: expect.any(String) } })
    expect(database.location.findFirst).toHaveBeenCalledWith({
      where: { id: BigInt(42), locationCode: { startsWith: 'psgc:' } }, select: { id: true },
    })
    expect(database.customer.updateMany).not.toHaveBeenCalled()
    expect(database.auditLog.createMany).not.toHaveBeenCalled()
  })

  it('does not write profile data when ownership cannot be established', async () => {
    database.$queryRaw.mockResolvedValue([])
    await expect(saveCustomerProfile(identity, signedProfile)).resolves.toMatchObject({ error: expect.any(String) })
    expect(database.user.update).not.toHaveBeenCalled()
    expect(database.auditLog.createMany).not.toHaveBeenCalled()
  })
})
