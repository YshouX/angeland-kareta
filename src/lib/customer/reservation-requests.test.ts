import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveReservationRequest, withdrawReservationRequest } from './reservation-requests'

const tx = vi.hoisted(() => ({
  $queryRaw: vi.fn(), $queryRawUnsafe: vi.fn(), reservation: { findFirstOrThrow: vi.fn(), update: vi.fn() },
  reservationChangeRequest: { findFirst: vi.fn(), update: vi.fn() },
  reservationExtension: { findFirst: vi.fn(), update: vi.fn() },
  auditLog: { createMany: vi.fn() },
}))
vi.mock('./db', () => ({ customerDb: () => ({ $transaction: (work: (db: typeof tx) => unknown) => work(tx) }) }))

const actor = { customerId: '5', userId: '8' }
const id = BigInt(19)
const reason = new FormData()
reason.set('reason', 'Schedule conflict')
const pending = {
  reservationStatus: 'pending', scheduleRevision: BigInt(2), guestCount: 3, items: [], changeRequests: [], extensions: [],
  bookedStartAt: new Date('2026-12-01T06:00:00+08:00'), bookedEndAt: new Date('2026-12-01T17:00:00+08:00'),
  createdAt: new Date('2026-11-20T08:00:00+08:00'),
}
beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ now: new Date('2026-11-22T12:00:00+08:00') })
})
afterEach(() => vi.useRealTimers())

describe('reservation requests', () => {
  it('fails before loading or mutating an unowned booking', async () => {
    tx.$queryRaw.mockResolvedValueOnce([])
    await expect(saveReservationRequest(actor, String(id), '2', 'cancellation', reason))
      .resolves.toEqual({ error: 'Reservation unavailable.' })
    expect(tx.$queryRaw).toHaveBeenCalledWith(expect.anything(), id, BigInt(5))
    expect(tx.reservation.findFirstOrThrow).not.toHaveBeenCalled()
  })

  it.each(['stale', 'duplicate', 'confirmed'] as const)('rejects %s cancellation requests without a write', async condition => {
    tx.$queryRaw.mockResolvedValueOnce([{ id }])
    tx.reservation.findFirstOrThrow.mockResolvedValue({
      ...pending,
      reservationStatus: condition === 'confirmed' ? 'confirmed' : 'pending',
      changeRequests: condition === 'duplicate' ? [{ requestType: 'cancellation', requestStatus: 'pending' }] : [],
    })
    const result = await saveReservationRequest(actor, String(id), condition === 'stale' ? '1' : '2', 'cancellation', reason)
    expect(result).toHaveProperty('error')
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1)
    expect(tx.reservation.update).not.toHaveBeenCalled()
  })

  it('submits through the pending request function, with the approved booking untouched', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ id }]).mockResolvedValueOnce([{ id: BigInt(41) }])
    tx.reservation.findFirstOrThrow.mockResolvedValue(pending)
    await expect(saveReservationRequest(actor, String(id), '2', 'cancellation', reason)).resolves.toEqual({ key: 'cancellation-41' })
    expect(tx.$queryRaw).toHaveBeenLastCalledWith(expect.arrayContaining([expect.stringContaining('angeland_submit_reservation_request')]),
      BigInt(8), id, 'cancellation', null, null, null, 'Schedule conflict')
    expect(tx.reservation.update).not.toHaveBeenCalled()
  })

  const request = { id: '41', revision: '0' }
  const requestId = BigInt(request.id)
  const initialRevision = BigInt(request.revision)
  const currentRequest = { revision: initialRevision, requestedAgainstRevision: pending.scheduleRevision }
  const changeWhere = { id: requestId, reservationId: id, requestedBy: BigInt(actor.userId), requestType: 'cancellation', requestStatus: 'pending' }

  it('edits the owned pending cancellation in place and keeps the booking separate', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ id }])
    tx.reservationChangeRequest.findFirst.mockResolvedValue(currentRequest)
    tx.reservation.findFirstOrThrow.mockResolvedValue({
      ...pending, changeRequests: [{ id: requestId, requestType: 'cancellation', requestStatus: 'pending' }],
    })
    await expect(saveReservationRequest(actor, String(id), '2', 'cancellation', reason, request)).resolves.toEqual({ key: 'cancellation-41' })
    expect(tx.reservationChangeRequest.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: changeWhere }))
    expect(tx.reservationChangeRequest.update).toHaveBeenCalledWith({
      where: { id: requestId, requestStatus: 'pending', revision: initialRevision },
      data: { requestedStartAt: null, requestedEndAt: null, requestedGuestCount: null, requestedFacilityId: null, replacedItemId: null,
        requestReason: 'Schedule conflict', revision: { increment: 1 } },
    })
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1)
    expect(tx.reservation.update).not.toHaveBeenCalled()
  })

  it('withdraws an owned cancellation and records the audit event with no booking write', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ id }])
    tx.reservationChangeRequest.findFirst.mockResolvedValue(currentRequest)
    await expect(withdrawReservationRequest(actor, String(id), 'cancellation', request)).resolves.toEqual({ key: 'cancellation-41' })
    expect(tx.reservationChangeRequest.update).toHaveBeenCalledWith({
      where: { id: requestId, requestStatus: 'pending', revision: initialRevision }, data: { requestStatus: 'withdrawn' },
    })
    expect(tx.auditLog.createMany).toHaveBeenCalledWith({ data: expect.objectContaining({ action: 'reservation_request_withdrawn' }) })
    expect(tx.reservation.findFirstOrThrow).not.toHaveBeenCalled()
  })

  it.each(['unowned', 'reviewed', 'stale'] as const)('rejects %s edit and withdrawal without writing', async mode => {
    tx.$queryRaw.mockResolvedValue(mode === 'unowned' ? [] : [{ id }])
    tx.reservationChangeRequest.findFirst.mockResolvedValue(mode === 'reviewed' ? null : { ...currentRequest, revision: BigInt(1) })
    await expect(saveReservationRequest(actor, String(id), '2', 'cancellation', reason, request)).resolves.toHaveProperty('error')
    await expect(withdrawReservationRequest(actor, String(id), 'cancellation', request)).resolves.toHaveProperty('error')
    expect(tx.reservationChangeRequest.update).not.toHaveBeenCalled()
    expect(tx.auditLog.createMany).not.toHaveBeenCalled()
  })

  it('validates edited reasons with the submission validator', async () => {
    await expect(saveReservationRequest(actor, String(id), '2', 'cancellation', new FormData(), request)).resolves.toHaveProperty('error')
    expect(tx.$queryRaw).not.toHaveBeenCalled()
  })

  it('rejects invalid extension hours on the server', async () => {
    tx.$queryRaw.mockResolvedValueOnce([{ id }])
    tx.reservationExtension.findFirst.mockResolvedValue({ revision: initialRevision, previousEndAt: pending.bookedEndAt })
    tx.reservation.findFirstOrThrow.mockResolvedValue({ ...pending, reservationStatus: 'confirmed' })
    const input = new FormData()
    input.set('reason', 'Extend the visit')
    input.set('hours', '0')
    await expect(saveReservationRequest(actor, String(id), '2', 'extension', input, request))
      .resolves.toEqual({ error: 'Enter the additional time in whole hours.' })
    expect(tx.reservationExtension.update).not.toHaveBeenCalled()
  })
})
