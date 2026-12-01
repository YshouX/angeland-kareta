import { PrismaClient } from '@/generated/prisma/client'
import { adminDatabase } from '@/lib/admin/database'
import type { PoolClient } from 'pg'
import { SerializedPrismaPg } from './prisma-pg'

const globalDb = globalThis as typeof globalThis & { customerPrisma?: PrismaClient }
export function customerDb() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.')
  return globalDb.customerPrisma ??= new PrismaClient({ adapter: new SerializedPrismaPg(adminDatabase()) })
}

export async function transaction<T>(work: (client: PoolClient) => Promise<T>) {
  const client = await adminDatabase().connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}
