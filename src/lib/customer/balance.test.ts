import { describe, expect, it } from 'vitest'
import { pesos, unpaidBalance } from './balance'

describe('Customer outstanding balance', () => {
  const charges = [{ amount:'3000.00',currency:'PHP' },{ amount:'100.50',currency:'PHP' }]
  it('credits each verified PayMongo reference once and includes verified manual payments', () => {
    const provider = { amount:'500.00',currency:'PHP',status:'verified',method:'PayMongo',reference:'fixture-payment' }
    const amount = unpaidBalance(charges, [
      provider, provider, { amount:'150.25',currency:'PHP',status:'verified',method:'cash' },
      { amount:'1000.00',currency:'PHP',status:'pending',method:'cash' },
      { amount:'1000.00',currency:'PHP',status:'rejected',method:'cash' },
      { amount:'1000.00',currency:'PHP',status:'refunded',method:'cash' },
    ])
    expect(pesos(amount!)).toBe('₱2,450.25')
  })

  it('keeps decimals exact and rejects unsupported mixed or ambiguous currency data', () => {
    expect(pesos(unpaidBalance([{ amount:'9007199254740993.09',currency:'PHP' }],[])!)).toBe('₱9,007,199,254,740,993.09')
    expect(unpaidBalance(charges,[{ amount:'1.00',currency:'USD',status:'verified',method:'cash' }])).toBeNull()
    const duplicate = { amount:'2.00',currency:'PHP',status:'verified',method:'PayMongo',reference:'conflict' }
    expect(unpaidBalance(charges,[duplicate,{ ...duplicate,amount:'3.00' }])).toBeNull()
  })
})
