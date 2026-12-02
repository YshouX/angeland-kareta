import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { dateOffset, manilaDate } from '../../src/lib/admin/report-filters'
import type { NotificationFeed } from '../../src/lib/admin/notification-feed'
import { expectInsideViewport, expectPageFits, viewports } from './viewport'

type Account = { email: string; password: string }
type RequestKind = 'change' | 'extension' | 'cancellation'
type Fixture = Record<'admin' | 'customer' | 'reservations' | 'payments' | 'restricted', Account> & {
  bookings: Record<RequestKind, { id: string; day: string; reference: string }>
}

const fixturePath = process.env.RESPONSIVE_NOTIFICATIONS_FIXTURES
const endpoint = '/api/admin/notifications'
const proof = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWPgddDCihiGlgQAmS0dwSl6fSkAAAAASUVORK5CYII=', 'base64')

test.use({ actionTimeout: 10_000 })

async function signIn(page: Page, account: Account, landing: RegExp) {
  await page.goto('/sign-in')
  await page.getByLabel('Email Address').fill(account.email)
  await page.getByLabel('Password', { exact: true }).fill(account.password)
  await page.getByRole('button', { name: 'Sign In', exact: true }).click()
  await expect(page).toHaveURL(landing)
}

async function feed(page: Page): Promise<NotificationFeed> {
  const response = await page.request.get(endpoint)
  expect(response.status()).toBe(200)
  return response.json()
}

const bell = (page: Page) => page.getByRole('button', { name: 'Notifications', exact: true })
const panel = (page: Page) => page.getByRole('dialog', { name: 'Notifications', exact: true })
const notice = (page: Page, title: string, ref: string) =>
  panel(page).getByRole('link', { name: new RegExp(title) }).filter({ hasText: ref })

test('operational notifications stay live and private across Customer, Admin and Staff sessions', async ({ browser, baseURL }) => {
  test.skip(!fixturePath, 'Use isolated notification fixtures for workflows that write to PostgreSQL.')
  test.setTimeout(150_000)
  const fixture: Fixture = JSON.parse(readFileSync(fixturePath!, 'utf8'))
  const contexts = await Promise.all(Array.from({ length: 6 }, (_, index) =>
    browser.newContext({ baseURL, ...(index === 2 && { reducedMotion: 'reduce' }) })))
  const [admin, other, reservations, payments, restricted, customer] =
    await Promise.all(contexts.map(context => context.newPage()))

  try {
    expect((await admin.request.get(endpoint)).status()).toBe(401)
    await Promise.all([
      signIn(admin, fixture.admin, /\/admin$/),
      signIn(other, fixture.admin, /\/admin$/),
      signIn(reservations, fixture.reservations, /\/admin\/reservations/),
      signIn(payments, fixture.payments, /\/admin\/payment-reviews/),
      signIn(restricted, fixture.restricted, /\/admin\/staff-home/),
      signIn(customer, fixture.customer, /\/customer/),
    ])
    expect((await customer.request.get(endpoint)).status()).toBe(401)
    expect((await restricted.request.get(endpoint + '/events')).status()).toBe(204)
    expect(await feed(restricted)).toMatchObject({ items: [], unread: 0, pending: 0 })
    await bell(restricted).click()
    await expect(panel(restricted)).toContainText('No notifications for your assigned modules.')
    await expect(bell(restricted)).not.toHaveAttribute('aria-describedby')
    await bell(admin).click()
    await bell(reservations).click()
    await bell(payments).click()
    const baseline = await feed(admin)
    const timeOrigin = await admin.evaluate(() => performance.timeOrigin)

    const day = dateOffset(manilaDate(), 130 + Math.floor(Math.random() * 360))
    async function book(wallet: boolean) {
      const date = wallet ? dateOffset(day, 1) : day
      await customer.goto('/customer/facilities/book?facility=1&visit=day_tour&date=' + date)
      await customer.getByRole('button', { name: 'Continue to review costs' }).click()
      await customer.getByRole('button', { name: 'Continue to payment' }).click()
      const transfer = 'TEST-' + crypto.randomUUID()
      if (wallet) {
        await customer.getByRole('radio', { name: /E-Wallet.*GCash/ }).check()
        await customer.getByLabel('Transfer reference').fill(transfer)
        await customer.locator('input[type=file]').setInputFiles({ name: 'proof.png', mimeType: 'image/png', buffer: proof })
      }
      await customer.getByRole('button', { name: 'Review reservation' }).click()
      await customer.getByRole('checkbox', { name: 'I accept the reservation policies.' }).check()
      await customer.evaluate(() => {
        const original = window.fetch.bind(window)
        const captured = window as Window & { retryBooking?: () => Promise<Response> }
        window.fetch = (resource, options) => {
          if (resource === '/api/customer/reservations' && options?.body instanceof FormData) {
            captured.retryBooking = () => original(resource, options)
          }
          return original(resource, options)
        }
      })
      await customer.getByRole('button', { name: 'Submit reservation' }).click()
      const ref = (await customer.getByRole('heading', { name: /^RES-/ }).textContent())!
      const id = new URL(customer.url()).pathname.split('/').at(-1)
      const repeated = await customer.evaluate(async () => {
        const retry = (window as Window & { retryBooking?: () => Promise<Response> }).retryBooking
        if (!retry) throw new Error('The booking request was not captured.')
        const response = await retry()
        return { status: response.status, data: await response.json() }
      })
      expect(repeated).toEqual({ status: 201, data: { id } })
      return ref
    }

    const cashRef = await book(false)
    await bell(customer).click()
    await expect(notice(customer, 'Reservation submitted', cashRef)).toBeVisible()
    await expect(notice(customer, 'Cash due at resort', cashRef)).toBeVisible()
    await customer.keyboard.press('Escape')
    await expect(bell(customer)).toBeFocused()
    await expect(notice(admin, 'New reservation', cashRef)).toBeVisible({ timeout: 15_000 })
    await expect(notice(admin, 'New reservation', cashRef)).toContainText('Awaiting approval')
    await expect(notice(admin, 'Cash payment requested', cashRef)).toBeVisible()
    await expect(notice(reservations, 'New reservation', cashRef)).toBeVisible()
    await expect(notice(reservations, 'Cash payment requested', cashRef)).toHaveCount(0)
    await expect(notice(payments, 'New reservation', cashRef)).toHaveCount(0)
    await expect(notice(payments, 'Cash payment requested', cashRef)).toBeVisible()
    expect(await feed(admin)).toMatchObject({ unread: baseline.unread + 2, pending: baseline.pending + 2 })
    expect(await admin.evaluate(() => performance.timeOrigin)).toBe(timeOrigin)
    expect(await bell(reservations).locator('svg').evaluate(svg => getComputedStyle(svg).animationName)).toBe('none')

    const walletRef = await book(true)
    await bell(customer).click()
    await expect(notice(customer, 'Payment under review', walletRef)).toBeVisible()
    await panel(customer).getByRole('button', { name: 'Close notifications', exact: true }).click()
    await expect(bell(customer)).toBeFocused()
    await expect(notice(admin, 'Payment proof uploaded', walletRef)).toHaveCount(1, { timeout: 15_000 })
    await expect(notice(admin, 'Payment proof uploaded', walletRef)).toContainText('Awaiting verification')
    await expect(notice(payments, 'Payment proof uploaded', walletRef)).toBeVisible()
    expect((await feed(admin)).items.filter(item => item.reservationReference === walletRef).map(item => item.kind).sort())
      .toEqual(['booking', 'proof'])

    for (const kind of ['change', 'extension', 'cancellation'] as const) {
      const booking = fixture.bookings[kind]
      await customer.goto('/customer/reservations/' + booking.id)
      await customer.getByRole('button', { name: 'Request ' + kind }).click()
      const form = customer.getByRole('dialog')
      if (kind === 'change') await form.getByLabel('Requested check-in date').fill(dateOffset(booking.day, 1))
      if (kind === 'extension') await form.getByLabel('Additional hours').fill('1')
      await form.getByLabel('Reason').fill('Isolated notification test')
      await form.getByRole('button', { name: 'Submit request' }).click()
      await expect(customer).toHaveURL(/tab=requests&saved=/)
      const title = kind[0].toUpperCase() + kind.slice(1) + ' request'
      await expect(notice(admin, title, booking.reference)).toBeVisible({ timeout: 15_000 })
      await expect(notice(reservations, title, booking.reference)).toBeVisible()
      await expect(notice(payments, title, booking.reference)).toHaveCount(0)
    }
    for (const viewport of viewports) {
      await admin.setViewportSize(viewport)
      if (viewport.width < 768) await expect(panel(admin)).toHaveClass(/admin-notification-sheet/)
      else await expect(panel(admin)).not.toHaveClass(/admin-notification-sheet/)
      await test.step('Panel fits at ' + viewport.width, () => expectInsideViewport(panel(admin)))
      await expectPageFits(admin, 'notifications at ' + viewport.width)
      if (viewport.width === 320) {
        await admin.keyboard.press('Tab')
        await expect.poll(() => panel(admin).evaluate(element => element.contains(document.activeElement))).toBe(true)
      }
    }
    await admin.setViewportSize({ width: 1440, height: 900 })
    const unread = (await feed(admin)).unread
    await expect(panel(admin).getByText(unread + ' unread notifications', { exact: true })).toBeAttached()
    await panel(admin).getByRole('button', { name: 'Unread', exact: true }).click()
    const bookingItem = notice(admin, 'New reservation', cashRef)
    await bookingItem.focus()
    await bookingItem.press('Enter')
    const bookingDialog = admin.getByRole('dialog', { name: 'Reservation details' })
    await expect(bookingDialog).toContainText(cashRef)
    await expect(bookingDialog.getByRole('button', { name: 'Confirm Reservation' })).toBeDisabled()
    await expect(bell(other)).toHaveAccessibleDescription((unread - 1) + ' unread')
    expect((await feed(admin)).items.find(item => item.reference === cashRef && item.kind === 'booking'))
      .toMatchObject({ unread: false, pending: true })
    expect((await feed(reservations)).items.find(item => item.reference === cashRef && item.kind === 'booking')?.unread).toBe(true)

    const changeRef = fixture.bookings.change.reference
    await notice(reservations, 'Change request', changeRef).click()
    const requestDialog = reservations.getByRole('dialog', { name: 'Request details' })
    await expect(requestDialog).toContainText(changeRef)
    await requestDialog.getByRole('button', { name: 'Reject request' }).click()
    await requestDialog.getByLabel('Reason for rejection').fill('Retain the fixture schedule.')
    await requestDialog.getByRole('button', { name: 'Confirm rejection' }).click()
    await expect(requestDialog.getByRole('status')).toContainText('Retain the fixture schedule.')
    await notice(payments, 'Cash payment requested', cashRef).click()
    const paymentDialog = payments.getByRole('dialog', { name: 'Payment details' })
    await expect(paymentDialog).toContainText(cashRef)
    await paymentDialog.getByRole('button', { name: 'Record cash received' }).click()
    await payments.getByLabel('Cash received (PHP)').fill('700')
    await payments.getByRole('button', { name: 'Confirm cash received' }).click()
    await expect(bookingDialog.getByRole('button', { name: 'Confirm Reservation' })).toBeEnabled({ timeout: 15_000 })
    await bookingDialog.getByRole('button', { name: 'Confirm Reservation' }).click()
    await bell(other).click()
    await expect(notice(other, 'Outstanding payment', cashRef)).toBeVisible({ timeout: 15_000 })
    await expect(notice(other, 'Payment verified', cashRef)).toBeVisible()
    await expect(notice(other, 'New reservation', cashRef)).toContainText('Reviewed')
    await expect(notice(other, 'Change request', changeRef)).toContainText('Reviewed')
    await paymentDialog.getByRole('button', { name: 'Close', exact: true }).click()
    await bell(payments).click()
    await notice(payments, 'Payment proof uploaded', walletRef).click()
    await expect(paymentDialog).toContainText(walletRef)
    await paymentDialog.getByRole('button', { name: 'Approve payment' }).click()
    await payments.getByRole('button', { name: 'Confirm approval' }).click()
    await expect(notice(other, 'Payment verified', walletRef)).toBeVisible()
    await bell(customer).click()
    const confirmed = notice(customer, 'Payment confirmed', walletRef)
    await expect(confirmed).toBeVisible()
    await confirmed.click()
    await expect(customer).toHaveURL(/\/customer\/payments\?payment=\d+/)
    await paymentDialog.getByRole('button', { name: 'Close', exact: true }).click()
    await bell(payments).click()
    await notice(payments, 'Outstanding payment', cashRef).click()
    const balanceDialog = payments.getByRole('dialog', { name: 'Reservation balance' })
    await expect(balanceDialog).toContainText(cashRef)
    await balanceDialog.getByLabel('Cash amount (PHP)').fill('1800')
    await balanceDialog.getByRole('button', { name: 'Record payment' }).click()
    await payments.getByRole('button', { name: 'Confirm cash payment' }).click()
    await expect(notice(other, 'Outstanding payment', cashRef)).toHaveCount(0)
    const pending = (await feed(other)).pending
    const firstPage = await feed(other)
    if (firstPage.next) {
      const next = await other.request.get(endpoint + '?before=' + firstPage.next)
      expect(next.ok()).toBe(true)
      const older: NotificationFeed = await next.json()
      const combined = [...firstPage.items, ...older.items]
      expect(new Set(combined.map(item => item.id)).size).toBe(combined.length)
      const dates = combined.map(item => Date.parse(item.createdAt))
      expect(dates).toEqual(dates.toSorted((a, b) => b - a))
    }

    await panel(other).getByRole('button', { name: 'Mark all as read' }).click()
    await expect(bell(admin)).not.toHaveAttribute('aria-describedby')
    await expect(bell(other)).not.toHaveAttribute('aria-describedby')
    await panel(other).getByRole('button', { name: 'Unread', exact: true }).click()
    await expect(panel(other)).toContainText('You’re all caught up.')
    expect((await feed(other)).pending).toBe(pending)
    expect((await feed(payments)).unread).toBeGreaterThan(0)
    await contexts[1].clearCookies()
    await signIn(other, fixture.admin, /\/admin$/)
    await expect(bell(other)).toBeVisible()
    expect(await feed(other)).toMatchObject({ unread: 0, pending })
    await other.route('**/api/admin/notifications?*', route => route.fulfill({
      json: { items: [], unread: 101, pending, latest: '101', next: null },
    }))
    await other.reload()
    await expect(bell(other)).toHaveAccessibleDescription('101 unread')
    await expect(bell(other)).toContainText('99+')
  } finally {
    await Promise.all(contexts.map(context => context.close()))
  }
})

test('the panel groups Philippine calendar dates and keeps controls visible while scrolling', async ({ page }, info) => {
  test.skip(!fixturePath, 'Use an isolated Admin session for the notification panel.')
  const fixture: Fixture = JSON.parse(readFileSync(fixturePath!, 'utf8'))
  await signIn(page, fixture.admin, /\/admin$/)
  await page.clock.setFixedTime(new Date('2026-11-27T16:05:00Z'))
  const items = [
    { id: '41', kind: 'booking', createdAt: '2026-11-27T16:03:00Z', pending: false, unread: false, verified: false },
    { id: '40', kind: 'booking', createdAt: '2026-11-27T15:59:00Z', pending: true, unread: true, verified: false },
    { id: '39', kind: 'cancellation', createdAt: '2026-11-27T15:55:00Z', pending: true, unread: true, verified: false },
    ...Array.from({ length: 10 }, (_, index) => ({
      id: String(38 - index), kind: 'balance', createdAt: '2026-11-26T15:59:00Z', pending: true, unread: true, verified: false,
    })),
  ].map(item => ({
    ...item,
    customer: 'Long Customer Name for Notification Layout',
    reference: 'RES-' + item.id + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    reservationReference: 'RES-' + item.id + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    href: '/admin/reservations?details=' + item.id,
  }))
  let visibleItems = items
  await page.route('**/api/admin/notifications?*', route => {
    const unreadOnly = new URL(route.request().url()).searchParams.get('filter') === 'unread'
    const unreadItems = visibleItems.filter(item => item.unread)
    return route.fulfill({ json: {
      items: unreadOnly ? unreadItems : visibleItems, latest: '41', next: null,
      unread: unreadItems.length, pending: visibleItems.filter(item => item.pending).length,
    } })
  })
  const dialog = panel(page)
  await bell(page).click()
  await expect(dialog.getByRole('heading', { level: 3 })).toHaveText(['Today', 'Yesterday', 'Earlier'])
  await expect(dialog.getByRole('link').nth(0)).toContainText('2 minutes ago')
  await expect(dialog.getByRole('link').nth(1).locator('time')).toHaveText('Yesterday')
  await expect(dialog.getByRole('link').nth(3).locator('time')).toHaveText('2 days ago')
  await expect(dialog.getByRole('link').nth(0)).toHaveAttribute('data-unread', 'false')
  await expect(dialog.getByRole('link').nth(1)).toHaveAttribute('data-unread', 'true')
  await expect(dialog.getByRole('link').nth(2)).toHaveAttribute('data-tone', 'red')
  await dialog.getByRole('button', { name: 'Unread', exact: true }).click()
  await expect(dialog.getByRole('heading', { level: 3 })).toHaveText(['Yesterday', 'Earlier'])
  await dialog.getByRole('button', { name: 'All', exact: true }).click()

  for (const viewport of [
    { width: 320, height: 568 }, { width: 768, height: 1024 },
    { width: 1280, height: 440 }, { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport)
    if (viewport.width < 768) await expect(dialog).toHaveClass(/admin-notification-sheet/)
    else await expect(dialog).not.toHaveClass(/admin-notification-sheet/)
    await expectInsideViewport(dialog)
    await expect(dialog.getByRole('heading', { level: 3 })).toHaveCount(3)
    if (viewport.width >= 768) {
      await expect.poll(async () => {
        const [popup, trigger] = await Promise.all([dialog.boundingBox(), bell(page).boundingBox()])
        return popup && trigger && popup.y >= trigger.y + trigger.height &&
          Math.abs(popup.x + popup.width - trigger.x - trigger.width) < 1
      }).toBe(true)
    }
    const box = (await dialog.boundingBox())!
    expect(box.height, `Panel height at ${viewport.width}px`).toBeLessThanOrEqual(520)
    if (viewport.width < 768) {
      expect(box.width).toBeCloseTo(viewport.width - 16, 0)
      for (const label of ['All', 'Unread', 'Mark all as read']) {
        expect((await dialog.getByRole('button', { name: label, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
      }
    } else {
      expect(box.width, `Panel width at ${viewport.width}px`).toBeGreaterThanOrEqual(400)
      expect(box.width, `Panel width at ${viewport.width}px`).toBeLessThanOrEqual(440)
    }
    const scroll = dialog.locator('.admin-notification-scroll')
    await scroll.evaluate(element => { element.scrollTop = 0 })
    await dialog.screenshot({ path: info.outputPath('panel-design-' + viewport.width + '.png') })
    const header = dialog.getByRole('heading', { name: 'Notifications', exact: true })
    const top = (await header.boundingBox())!.y
    await scroll.evaluate(element => { element.scrollTop = element.scrollHeight })
    await expect.poll(() => scroll.evaluate(element => element.scrollTop)).toBeGreaterThan(0)
    expect((await header.boundingBox())!.y).toBeCloseTo(top, 0)
    await expectInsideViewport(dialog.getByRole('button', { name: 'Mark all as read' }))
    await expectPageFits(page, 'notification layout at ' + viewport.width)
    expect(await dialog.getByRole('link').first().evaluate(row => {
      const title = row.querySelector('strong')!.getBoundingClientRect()
      const timestamp = row.querySelector('time')!.getBoundingClientRect()
      return row.scrollWidth <= row.clientWidth && title.right <= timestamp.left
    })).toBe(true)
  }
  const populatedHeight = (await dialog.boundingBox())!.height
  visibleItems = items.slice(0, 2)
  await page.reload()
  await bell(page).click()
  await expect(dialog.getByRole('link')).toHaveCount(2)
  expect((await dialog.boundingBox())!.height).toBeLessThan(populatedHeight)
  const scroll = dialog.locator('.admin-notification-scroll')
  expect(await scroll.evaluate(element => element.scrollHeight <= element.clientHeight + 1)).toBe(true)
})
