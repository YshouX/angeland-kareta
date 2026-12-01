import { Pool } from 'pg'

let pool: Pool | undefined

export function adminDatabase() {
  if (pool) return pool
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error('DATABASE_URL is required for Admin access.')
  pool = new Pool({
    connectionString,
    max: 6,
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,
    // Prisma's pg adapter expects timestamptz values to arrive in UTC.
    onConnect: async client => { await client.query("SET TIME ZONE 'UTC'") },
  })
  pool.on('error', error => console.error('Idle Admin database connection failed', error))
  return pool
}
