import { describe, expect, it, vi } from 'vitest'
import { SerializedPrismaPg } from './prisma-pg'

const adapter = vi.hoisted(() => ({ startTransaction: vi.fn() }))
vi.mock('@prisma/adapter-pg', () => ({
  PrismaPg: class {
    async connect() { return { ...adapter } }
  },
}))

const query = (sql: string) => ({ sql, args: [], argTypes: [] })

describe('Prisma PostgreSQL transactions', () => {
  it('waits for the first query before running another query or releasing the connection', async () => {
    const events: string[] = []
    const first = Promise.withResolvers<void>()
    adapter.startTransaction.mockResolvedValue({
      async queryRaw() { events.push('read'); await first.promise },
      async executeRaw() { events.push('write'); return 1 },
      async commit() { events.push('commit') },
      async rollback() { events.push('rollback') },
    })
    const connection = await new SerializedPrismaPg({}).connect()
    const transaction = await connection.startTransaction('REPEATABLE READ')
    const read = transaction.queryRaw(query('SELECT 1'))
    const write = transaction.executeRaw(query('UPDATE'))
    const commit = transaction.commit()
    await Promise.resolve()
    expect(events).toEqual(['read'])
    first.resolve()
    await Promise.all([read, write, commit])
    expect(events).toEqual(['read', 'write', 'commit'])
    expect(adapter.startTransaction).toHaveBeenCalledWith('REPEATABLE READ')
  })

  it('preserves a query failure and still lets Prisma roll back on the same connection', async () => {
    const error = new Error('original database error')
    const executeRaw = vi.fn().mockResolvedValue(0)
    const rollback = vi.fn().mockResolvedValue(undefined)
    adapter.startTransaction.mockResolvedValue({
      queryRaw: vi.fn().mockRejectedValue(error), executeRaw, rollback, commit: vi.fn(),
    })
    const connection = await new SerializedPrismaPg({}).connect()
    const transaction = await connection.startTransaction()
    await expect(transaction.queryRaw(query('SELECT invalid'))).rejects.toBe(error)
    await transaction.executeRaw(query('ROLLBACK'))
    await transaction.rollback()
    expect(executeRaw).toHaveBeenCalledWith(query('ROLLBACK'))
    expect(rollback).toHaveBeenCalledOnce()
  })
})
