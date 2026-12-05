import { reservePasswordSignInAttempt } from '../../src/lib/auth-rate-limit'
import { adminDatabase } from '../../src/lib/admin/database'

async function run() {
  const database = new URL(process.env.DATABASE_URL ?? '')
  if (!['localhost', '127.0.0.1', '[::1]'].includes(database.hostname) ||
      !/^\/tara_server_audit_[a-f0-9]{12}$/.test(database.pathname)) {
    throw new Error('Expected a disposable local audit database.')
  }

  const email = 'audit-admin@example.test'
  const network = process.env.TARA_AUDIT_NETWORK ?? ''
  const attempts = Number(process.env.TARA_AUDIT_ATTEMPTS ?? '0')
  const results = []
  try {
    for (let attempt = 0; attempt < attempts; attempt++) {
      results.push(await reservePasswordSignInAttempt(network, email))
    }
    process.stdout.write(JSON.stringify({ pid: process.pid, results }))
  } finally {
    await adminDatabase().end()
  }
}

void run().catch(() => {
  process.stderr.write('The Administrator sign-in audit worker failed.\n')
  process.exitCode = 1
})
