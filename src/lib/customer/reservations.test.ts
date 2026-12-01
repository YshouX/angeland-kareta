import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadReservation, loadReservationList } from './reservations'
import { emptyFilters, reservationStatusLabel } from './reservation-options'

const database = vi.hoisted(() => ({ reservation: { findFirst: vi.fn(), count: vi.fn(), findMany: vi.fn() } }))
vi.mock('./db', () => ({ customerDb: () => database }))

beforeEach(() => vi.resetAllMocks())

describe('reservation reads', () => {
  it('queries a detail by both reservation ID and customer ID and returns unavailable when missing', async () => {
    database.reservation.findFirst.mockResolvedValue(null)
    await expect(loadReservation(BigInt(5), BigInt(8), BigInt(19))).resolves.toBeNull()
    expect(database.reservation.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { customerId: BigInt(5), id: BigInt(19) },
    }))
  })

  it.each(['current', 'history'] as const)('paginates %s bookings newest first, with filters scoped to the customer', async tab => {
    database.reservation.count.mockResolvedValue(16)
    database.reservation.findMany.mockResolvedValue([])
    await loadReservationList(BigInt(5), { ...emptyFilters, tab, q: 'RA-42', page: 2 })
    const first = database.reservation.count.mock.calls[0][0]
    expect(first.where).toMatchObject({ customerId: BigInt(5), OR: [
      { referenceCode: { contains: 'RA-42' } }, { items: { some: { facility: { name: { contains: 'RA-42' } } } } },
    ] })
    expect(database.reservation.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: first.where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: 15, take: 15,
    }))
  })

  it('labels persisted booking statuses and leaves an unknown status legible', () => {
    expect(['pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled', 'no_show'].map(reservationStatusLabel))
      .toEqual(['Pending', 'Confirmed', 'Checked In', 'Completed', 'Cancelled', 'No Show'])
    expect(reservationStatusLabel('unknown_status')).toBe('Unknown status')
  })
})
