import type { ClientConfig } from 'pg'

export function databaseConnectionOptions(connectionString: string | undefined): ClientConfig {
  const ca = process.env.DATABASE_CA_CERT
  if (!ca || !connectionString) return { connectionString }

  const url = new URL(connectionString)
  // node-postgres gives URL TLS parameters precedence over the ssl object.
  for (const parameter of ['sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'uselibpqcompat']) {
    url.searchParams.delete(parameter)
  }

  return {
    connectionString: url.toString(),
    ssl: { ca, rejectUnauthorized: true },
  }
}
