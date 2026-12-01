import { execFile, spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { promisify } from 'node:util'
import { chromium, expect, type BrowserContext } from '@playwright/test'

type Booking = { id: string; reference: string; payment: string; customer: string }
type Role = 'owner' | 'other' | 'viewer' | 'reviewer' | 'dashboardStaff' | 'admin'
type Fixture = {
  sessions: Record<Role, { name: string; value: string }>
  first: Booking
  second: Booking
  cash: Booking
  walkIn: string
  cancellation: string
  databaseUrl: string
}

const reservation = (booking: Booking) => '/customer/reservations/' + booking.id
const proof = (booking: Booking) => '/api/customer/payments/' + booking.payment + '/proof'

export async function checkOwnershipInBrowser({ sessions, first, second, cash, walkIn, cancellation, databaseUrl }: Fixture) {
  const database = new URL(databaseUrl)
  if (!['localhost', '127.0.0.1', '[::1]'].includes(database.hostname) ||
      !/^\/tara_server_audit_[a-f0-9]{12}$/.test(database.pathname)) {
    throw new Error('Expected the disposable local ownership audit database.')
  }
  const listener = createServer().listen(0, '127.0.0.1')
  await once(listener, 'listening')
  const address = listener.address()
  if (!address || typeof address === 'string') throw new Error('Could not allocate an audit port.')
  const port = String(address.port)
  const baseURL = 'http://127.0.0.1:' + port
  await new Promise<void>((resolve, reject) => listener.close(error => error ? reject(error) : resolve()))
  const next = 'node_modules/next/dist/bin/next'
  const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: 'production', DATABASE_URL: databaseUrl, AUTH_URL: baseURL, NEXT_TELEMETRY_DISABLED: '1',
    AUTH_GOOGLE_ID: '', AUTH_GOOGLE_SECRET: '', RESEND_API_KEY: '', PAYMONGO_SECRET_KEY: '',
    PAYMONGO_WEBHOOK_SECRET: '', ADMIN_CREDENTIAL_HASHES: '', PUBLIC_MEDIA_BASE_URL: '' }
  await promisify(execFile)(process.execPath, [next, 'build'], { env, timeout: 120_000 })
  const server = spawn(process.execPath, [next, 'start', '--hostname', '127.0.0.1', '--port', port], {
    detached: process.platform !== 'win32',
    env,
  })
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('The local audit app did not start.')), 30_000)
      server.once('error', error => { clearTimeout(timeout); reject(error) })
      server.once('exit', code => { clearTimeout(timeout); reject(new Error('Audit app stopped with code ' + code)) })
      server.stdout.on('data', (chunk: Buffer) => {
        if (chunk.toString().includes('Ready')) { clearTimeout(timeout); resolve() }
      })
      server.stderr.resume()
    })
    browser = await chromium.launch({ channel: 'chrome', args: process.platform === 'win32' ? ['--in-process-gpu'] : [] })
    const contextFor = async (role?: Role, width = 1440) => {
      const context = await browser!.newContext({ baseURL, viewport: { width, height: 900 } })
      await context.route('**/*', route => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort())
      if (role) await context.addCookies([{ ...sessions[role], url: baseURL }])
      return context
    }

    for (const [role, own, foreign, width] of [
      ['owner', first, second, 1440], ['other', second, first, 390],
    ] as const) {
      const context = await contextFor(role, width)
      const page = await context.newPage()
      await page.goto('/customer')
      await page.getByRole('button', { name: 'View Details ' + own.reference, exact: true }).click()
      await expect(page.getByRole('dialog', { name: 'Reservation ' + own.reference })).toBeVisible()
      await expect(page.getByText(foreign.reference, { exact: true })).toHaveCount(0)
      await page.goto('/customer/reservations')
      await expect(page.getByText(foreign.reference, { exact: true })).toHaveCount(0)
      await page.getByRole('link', { name: 'View Details for ' + own.reference, exact: true }).click()
      await expect(page).toHaveURL(new RegExp(reservation(own)))
      await expect(page.getByRole('heading', { name: own.reference, exact: true })).toBeVisible()
      if (role === 'owner') {
        await page.goto('/customer/reservations?tab=requests')
        await expect(page.getByText('Synthetic schedule request')).toBeVisible()
      } else {
        const result = await context.request.get('/customer/reservations?tab=requests')
        expect(await result.text()).not.toContain('Synthetic schedule request')
      }
      const hiddenReservation = await context.request.get(reservation(foreign))
      const hiddenReservationBody = await hiddenReservation.text()
      expect(hiddenReservationBody).not.toContain(foreign.reference)
      expect(hiddenReservationBody).toMatch(/This page could not be found|NEXT_HTTP_ERROR_FALLBACK;404/)
      expect([200, 404]).toContain(hiddenReservation.status())
      await page.goto('/customer/payments')
      await expect(page.getByText(foreign.reference, { exact: true })).toHaveCount(0)
      await page.locator(`a[href*="payment=${own.payment}"]`).first().click()
      const payment = page.getByRole('dialog', { name: 'Payment details', exact: true })
      await expect(payment.getByText(own.reference, { exact: true })).toBeVisible()
      const openProof = payment.getByRole('link', { name: 'Open full image' })
      await expect(openProof).toHaveAttribute('href', proof(own))
      const popup = page.waitForEvent('popup')
      await openProof.click()
      await expect(await popup).toHaveURL(baseURL + proof(own))
      expect((await context.request.get(proof(own))).status()).toBe(200)
      await page.goto('/customer/payments?payment=' + foreign.payment)
      await expect(page.getByRole('dialog', { name: 'Payment unavailable' })).toBeVisible()
      await expect(page.getByText(foreign.reference, { exact: true })).toHaveCount(0)
      const hiddenProof = await context.request.get(proof(foreign))
      expect(hiddenProof.status()).toBe(404)
      expect((await hiddenProof.body()).byteLength).toBe(0)
      await context.close()
    }

    async function confirmWorkspace(context: BrowserContext, canAct: boolean) {
      const page = await context.newPage()
      const assertAction = async (name: string) => {
        const action = page.getByRole('button', { name, exact: true })
        if (canAct) await expect(action).toBeVisible()
        else await expect(action).toHaveCount(0)
      }
      await page.goto('/admin/reservations?q=' + cash.reference)
      await assertAction('Walk-in Reservation')
      await page.getByRole('link', { name: 'View details for ' + cash.reference, exact: true }).click()
      await expect(page.getByRole('dialog').getByText(cash.reference, { exact: true })).toBeVisible()
      await assertAction('Confirm Reservation')
      await assertAction('Reject Reservation')
      await page.goto('/admin/reservation-requests')
      await page.getByRole('link', { name: (canAct ? 'Review ' : 'View details for ') + cancellation, exact: true }).click()
      await expect(page.getByRole('dialog').getByText('Synthetic schedule request')).toBeVisible()
      await assertAction('Reject request')
      await page.goto('/admin/payment-reviews')
      await page.getByRole('link', { name: (canAct ? 'Review' : 'View Details') + ' for OWNERSHIP-101', exact: true }).click()
      await expect(page.getByRole('dialog').getByText(first.reference, { exact: true })).toBeVisible()
      await assertAction('Approve payment')
      const proofLink = page.getByRole('link', { name: /Open payment proof/ })
      if (canAct) await expect(proofLink).toBeVisible()
      else await expect(proofLink).toHaveCount(0)
      expect((await context.request.get(proof(first) + '?review=1')).status()).toBe(canAct ? 200 : 404)
      await page.goto('/admin/payment-reviews?payment=' + cash.payment)
      await expect(page.getByRole('dialog').getByText(cash.reference, { exact: true })).toBeVisible()
      await assertAction('Record cash received')
      await page.goto('/admin/payment-reviews?tab=balances&reservation=' + walkIn)
      const balance = page.getByRole('dialog', { name: 'Reservation Balance', exact: true })
      await expect(balance.getByText('Verified payments', { exact: true })).toBeVisible()
      await assertAction('Record payment')
      await page.goto('/admin/customers?customer=' + second.customer)
      await expect(page.getByRole('dialog').getByRole('heading', { name: 'Personal information', exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Disable Account', exact: true })).toHaveCount(0)
    }
    await confirmWorkspace(await contextFor('viewer', 768), false)
    await confirmWorkspace(await contextFor('reviewer'), true)
    const adminPage = await (await contextFor('admin')).newPage()
    await adminPage.goto('/admin/customers?customer=' + second.customer)
    await expect(adminPage.getByRole('button', { name: 'Disable Account', exact: true })).toBeVisible()

    const dashboardOnly = await (await contextFor('dashboardStaff')).newPage()
    await dashboardOnly.goto('/admin')
    await expect(dashboardOnly.getByRole('heading', { name: 'Recent Reservations' })).toHaveCount(0)
    for (const path of ['/admin/reservations?details=' + cash.id, '/admin/payment-reviews?payment=' + first.payment]) {
      await dashboardOnly.goto(path)
      await expect(dashboardOnly).toHaveURL(/\/admin\/staff-home\?denied=1/)
      await expect(dashboardOnly.getByRole('dialog')).toHaveCount(0)
    }

    const signedOut = await contextFor()
    const anonymousPage = await signedOut.newPage()
    for (const path of [reservation(first), '/customer/payments?payment=' + first.payment, '/admin/reservations?details=' + cash.id]) {
      await anonymousPage.goto(path)
      await expect(anonymousPage).toHaveURL(/\/sign-in/)
      await expect(anonymousPage.getByText(first.reference, { exact: true })).toHaveCount(0)
    }
    expect((await signedOut.request.get(proof(first))).status()).toBe(404)
  } finally {
    await browser?.close()
    if (server.pid && server.exitCode === null && server.signalCode === null) {
      const exited = once(server, 'exit')
      if (process.platform === 'win32') {
        await promisify(execFile)('taskkill.exe', ['/PID', String(server.pid), '/T', '/F'])
      } else {
        process.kill(-server.pid, 'SIGTERM')
      }
      await exited
    }
  }
}
