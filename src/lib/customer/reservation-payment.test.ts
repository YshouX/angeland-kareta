import { describe, expect, it } from 'vitest'
import { paymentProgressPercent } from './balance'
import { visitWindow } from './facility-options'
import { reservationMoney } from './reservation-payment'

const standard = visitWindow('overnight', '2026-11-25')!
const pay = (status: string, amount: number, referenceNumber: string) => ({
  amount, currency: 'PHP', paymentMethod: 'paymongo', paymentStatus: status, referenceNumber, verificationSource: null,
})
const base = {
  bookedStartAt: standard.start,
  bookedEndAt: standard.end,
  items: [
    { rateUnit: 'overnight', unitRateAtBooking: 1250, currency: 'PHP' },
    { rateUnit: 'add_on', unitRateAtBooking: 150, currency: 'PHP' },
  ],
  payments: [pay('verified', 500, 'paid'), pay('verified', 500, 'paid'), pay('pending', 850, 'pending'), pay('rejected', 550, 'rejected'), pay('refunded', 720, 'refunded')],
  extensions: [],
}

describe('reservation charges', () => {
  it('uses historical rates and add-ons and deducts each verified transaction once', () => {
    const payment = reservationMoney(base)
    expect(payment).toMatchObject({
      rentalTotal: BigInt(125000), extrasTotal: BigInt(15000), total: BigInt(140000), paid: BigInt(50000), balance: BigInt(90000),
      status: 'Processing',
    })
    expect(paymentProgressPercent(payment.total, payment.paid)).toBe(35.71)
  })

  it('bounds the progress indicator and handles unavailable charges', () => {
    expect(paymentProgressPercent(BigInt(250000), BigInt(0))).toBe(0)
    expect(paymentProgressPercent(BigInt(250000), BigInt(250000))).toBe(100)
    expect(paymentProgressPercent(BigInt(250000), BigInt(300000))).toBe(100)
    expect(paymentProgressPercent(BigInt(0), BigInt(50000))).toBe(0)
    expect(paymentProgressPercent(null, BigInt(50000))).toBeNull()
    expect(paymentProgressPercent(BigInt(250000), null)).toBeNull()
  })

  it('includes approved extension charges and verified extension transactions', () => {
    expect(reservationMoney({
      ...base, bookedEndAt: new Date(+standard.end + 3_600_000),
      extensions: [{ extensionAmount: 100, previousEndAt: standard.end, currency: 'PHP', payments: [pay('verified', 100, 'extension')] }],
    })).toMatchObject({ total: BigInt(150000), paid: BigInt(60000), balance: BigInt(90000) })
  })

  it('keeps separate resort charges out of a facility-only booking and credits verified payments', () => {
    expect(reservationMoney({
      ...base, items: [base.items[0]], payments: [pay('pending', 1000, 'transfer')],
      bookingCharges: { facilityOnly: true, entrance: [], addons: [], depositCents: 50000 },
    })).toMatchObject({ entranceTotal: null, total: BigInt(125000), paid: BigInt(0), balance: BigInt(125000), downPayment: BigInt(50000) })
  })

  it('leaves ambiguous multi-day totals unavailable while retaining recorded verified payments', () => {
    expect(reservationMoney({ ...base, bookedEndAt: new Date(+standard.end + 86_400_000) }))
      .toMatchObject({ total: null, balance: null, paid: BigInt(50000) })
  })

  it('multiplies the recorded nightly rate by the original nights and prices extensions separately', () => {
    const stay = visitWindow('overnight', '2026-12-30', '2027-01-02')!
    expect(reservationMoney({ ...base, bookedStartAt: stay.start, bookedEndAt: new Date(+stay.end + 3_600_000),
      items: [{ rateUnit: 'overnight', unitRateAtBooking: 3500, currency: 'PHP' }], payments: [],
      extensions: [{ extensionAmount: 100, previousEndAt: stay.end, currency: 'PHP', payments: [] }],
      bookingCharges: { entrance: [], addons: [], depositCents: 50000, facilityOnly: true, nights: 3 },
    })).toMatchObject({ rentalTotal: BigInt(1050000), total: BigInt(1060000), balance: BigInt(1060000) })
  })
})
