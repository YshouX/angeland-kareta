import { verifyAdminCredentials } from '../../src/lib/admin/auth'
import { adminDatabase } from '../../src/lib/admin/database'

async function run() {
  const database = new URL(process.env.DATABASE_URL ?? '')
  if (!['localhost', '127.0.0.1', '[::1]'].includes(database.hostname) ||
      !/^\/tara_server_audit_[a-f0-9]{12}$/.test(database.pathname)) {
    throw new Error('Expected a disposable local audit database.')
  }

  const email = 'audit-admin@example.test'
  const passwords: string[] = JSON.parse(process.env.TARA_AUDIT_PASSWORDS ?? '[]')
  const results = []
  try {
    for (const password of passwords) results.push(Boolean(await verifyAdminCredentials(email, password)))
    process.stdout.write(JSON.stringify({ pid: process.pid, results }))
  } finally {
    await adminDatabase().end()
  }
}

void run().catch(() => {
  process.stderr.write('The Administrator sign-in audit worker failed.\n')
  process.exitCode = 1
})
