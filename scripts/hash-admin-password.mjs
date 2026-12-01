import { randomBytes, scryptSync } from 'node:crypto'

const password = process.env.ADMIN_BOOTSTRAP_PASSWORD
if (!password?.trim() || password.length < 14 || password.length > 1024) {
  console.error('Set ADMIN_BOOTSTRAP_PASSWORD to a password between 14 and 1024 characters.')
  process.exit(1)
}

const salt = randomBytes(16)
console.log(salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex'))
