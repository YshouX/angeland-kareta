import { expect, test, type Page } from '@playwright/test'
import { dateOffset, manilaDate } from '../../src/lib/admin/report-filters'
import { visitWindow } from '../../src/lib/customer/facility-options'
import { expectInsideViewport, expectPageFits } from './viewport'

const adminState = process.env.RESPONSIVE_ADMIN_STATE
const creatorState = process.env.RESPONSIVE_WALK_IN_STAFF_STATE
const viewerState = process.env.RESPONSIVE_WALK_IN_VIEWER_STATE
const customerState = process.env.RESPONSIVE_CUSTOMER_STATE
const path = '/admin/reservations/walk-in'
const submitPath = path + '/submit'
const widths = [320, 375, 425, 768, 1024, 1440, 1920]
const sampleProof = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWPgddDCihiGlgQAmS0dwSl6fSkAAAAASUVORK5CYII=', 'base64')

test.use({ actionTimeout: 10_000 })
test.skip(process.env.RESPONSIVE_WALK_IN_WRITES !== '1' || !adminState || !creatorState || !viewerState || !customerState,
  'Use isolated walk-in fixtures with Admin, Customer, creator Staff, and viewer Staff sessions.')

const trigger = (page: Page) => page.getByRole('button', { name: 'Walk-in Reservation', exact: true })
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Walk-in Reservation', exact: true })

async function openWalkIn(page: Page) {
  await trigger(page).click()
  await expect(dialog(page).getByRole('heading', { name: 'Customer Information' })).toBeVisible()
}

async function selectCustomer(page: Page, query: string) {
  await page.getByLabel('Find a customer').fill(query)
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await page.getByRole('button', { name: new RegExp('^' + query) }).click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
}

async function visit(page: Page, date: string, type = 'day_tour') {
  await page.getByLabel('Facility category').selectOption('rooms')
  await page.getByRole('combobox', { name: 'Facility', exact: true }).selectOption({ label: 'Amihan Teepee Room' })
  await page.getByLabel('Visit type').selectOption(type)
  await page.getByLabel('Actual Pax').fill('4')
  await page.getByLabel(/^Arrival date/).fill(date)
  await dialog(page).getByRole('button', { name: 'Continue', exact: true }).click()
}

const amount = (page: Page, label: string) => page.getByText(label, { exact: true }).locator('..').locator('dd')

test('both walk-in entry points retain the page, protect drafts, and restore focus', async ({ browser }) => {
  const context = await browser.newContext({ storageState: adminState, viewport: { width: 320, height: 480 } })
  try {
    const page = await context.newPage()
    for (const path of ['/admin?basis=booking', '/admin/reservations?channel=walk_in']) {
      await page.goto(path)
      const url = page.url()
      await openWalkIn(page)
      await expect(page).toHaveURL(url)
      await expect(page.locator('body')).toHaveAttribute('data-scroll-locked', /.+/)
      await expect(dialog(page).getByRole('link', { name: /^Back to / })).toHaveCount(0)
      await page.keyboard.press('Shift+Tab')
      expect(await dialog(page).evaluate(modal => modal.contains(document.activeElement))).toBe(true)
      await page.keyboard.press('Escape')
      await expect(dialog(page)).toHaveCount(0)
      await expect(trigger(page)).toBeFocused()
      await expect(page.locator('body')).not.toHaveAttribute('data-scroll-locked', /.+/)

      await openWalkIn(page)
      const input = dialog(page).getByLabel('Find a customer')
      await input.fill('Unsaved customer search')
      await page.keyboard.press('Escape')
      const discard = page.getByRole('alertdialog', { name: 'Discard this reservation draft?' })
      await expectInsideViewport(discard)
      await expect(discard.getByRole('button', { name: 'Keep Editing' })).toBeFocused()
      await discard.getByRole('button', { name: 'Keep Editing' }).click()
      await expect(discard).toHaveCount(0)
      await expect(input).toHaveValue('Unsaved customer search')
      await expect(input).toBeFocused()
      await dialog(page).getByRole('button', { name: 'Close walk-in reservation' }).click()
      await expect(discard).toBeVisible()
      await discard.getByRole('button', { name: 'Keep Editing' }).click()
      await expect(page.locator('[data-slot="alert-dialog-overlay"]')).toHaveCount(0)
      await page.mouse.click(3, 100)
      await expect(discard).toBeVisible()
      await discard.getByRole('button', { name: 'Keep Editing' }).click()
      await dialog(page).getByRole('button', { name: 'Cancel', exact: true }).click()
      await expect(discard).toBeVisible()
      await discard.getByRole('button', { name: 'Discard Draft' }).click()
      await expect(dialog(page)).toHaveCount(0)
      await expect(trigger(page)).toBeFocused()
      await expect(page).toHaveURL(url)
      await openWalkIn(page)
      await expect(input).toHaveValue('')
      await page.keyboard.press('Escape')
      await expect(dialog(page)).toHaveCount(0)
    }
  } finally {
    await context.close()
  }
})

test('reception creates walk-ins, records payment, and keeps check-in separate', async ({ browser }, info) => {
  test.setTimeout(90_000)
  const admin = await browser.newContext({ storageState: adminState })
  const staff = await browser.newContext({ storageState: creatorState })
  const viewer = await browser.newContext({ storageState: viewerState })
  const guest = await browser.newContext({ storageState: customerState })
  const page = await admin.newPage()
  const formAlert = dialog(page).getByRole('alert')
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const name = 'Reception Guest ' + Date.now().toString().slice(-6)
  const today = manilaDate()
  const window = visitWindow('day_tour', today)!
  const now = new Date()
  const day = now < window.end ? today : dateOffset(today, 1)
  const canArrive = now >= window.start && now < window.end
  try {
    await page.goto('/admin?basis=booking')
    const dashboard = page.url()
    const arrivals = page.getByRole('heading', { name: 'Arrivals Today' }).locator('..').locator('strong')
    await expect(arrivals).toHaveText(/^\d+$/)
    const before = Number(await arrivals.textContent())
    await openWalkIn(page)
    await expect(page).toHaveURL(dashboard)
    await dialog(page).getByRole('button', { name: 'Continue', exact: true }).click()
    await expect(formAlert).toContainText('select an existing customer')
    await page.getByRole('button', { name: 'New walk-in customer' }).click()
    await page.getByLabel('First name').fill(name)
    await page.getByLabel('Last name').fill('Fixture')
    const phone = '0917' + Date.now().toString().slice(-7)
    await page.getByLabel('Contact number').fill(phone)
    await page.getByLabel('Origin location').selectOption({ index: 1 })
    const dimensions = new Map<number, { width: number; height: number }>()
    async function fitStep(label: string, action = 'Continue') {
      const modal = dialog(page)
      for (const width of widths) {
        const height = width === 320 ? 480 : 850
        await page.setViewportSize({ width, height })
        await expectPageFits(page, label + ' at ' + width)
        await expectInsideViewport(modal)
        await expectInsideViewport(modal.getByRole('button', { name: 'Close walk-in reservation' }))
        await expectInsideViewport(modal.getByRole('button', { name: action, exact: true }))
        const bounds = (await modal.boundingBox())!
        expect(bounds.width).toBeLessThanOrEqual(Math.min(width - 16, 864))
        expect(Math.abs(bounds.x + bounds.width / 2 - width / 2)).toBeLessThanOrEqual(1)
        expect(Math.abs(bounds.y + bounds.height / 2 - height / 2)).toBeLessThanOrEqual(1)
        const previous = dimensions.get(width)
        if (previous) {
          expect(bounds.width).toBeCloseTo(previous.width)
          expect(bounds.height).toBeCloseTo(previous.height)
        } else dimensions.set(width, bounds)
        const fields = modal.locator('.walk-in-fields')
        expect(await fields.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1)
        if (width === 320 && label === 'review') {
          await fields.evaluate(element => { element.scrollTop = element.scrollHeight })
          expect(await fields.evaluate(element => element.scrollTop)).toBeGreaterThan(0)
          await expectInsideViewport(modal.getByRole('button', { name: action, exact: true }))
        }
        if ((width === 375 || width === 1440) && (label === 'customer' || label === 'review')) {
          await page.screenshot({ path: info.outputPath(label + '-' + width + '.png'), animations: 'disabled' })
        }
      }
    }
    await fitStep('customer')
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await expect(page.getByLabel(/^Arrival date/)).toHaveValue(today)
    await fitStep('visit')
    await visit(page, day)
    await expect(page.getByText('Available for the selected visit')).toBeVisible()
    await fitStep('payment')
    await expect(amount(page, 'Total reservation charges')).toHaveText('₱2,500.00')
    await page.getByLabel('Payment option').selectOption('cash')
    await page.getByLabel(/Actual cash received/).fill('499.99')
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await expect(formAlert).toContainText('minimum payment')
    await page.getByLabel(/Actual cash received/).fill('2500.01')
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await expect(formAlert).toContainText('no greater than the total')
    await page.getByRole('button', { name: 'Use full amount' }).click()
    await expect(amount(page, 'Remaining balance')).toHaveText('₱0.00')
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await expect(dialog(page).locator('li[aria-current="step"]')).toHaveText('Review')
    await dialog(page).getByRole('button', { name: 'Back', exact: true }).click()
    await expect(page.getByLabel(/Actual cash received/)).toHaveValue('2500.00')
    await dialog(page).getByRole('button', { name: 'Back', exact: true }).click()
    await expect(page.getByLabel('Actual Pax')).toHaveValue('4')
    await dialog(page).getByRole('button', { name: 'Back', exact: true }).click()
    await expect(page.getByLabel('First name')).toHaveValue(name)
    for (let step = 0; step < 3; step++) await dialog(page).getByRole('button', { name: 'Continue', exact: true }).click()
    await fitStep('review', 'Create Reservation')
    const request = page.waitForRequest(req => req.url().endsWith(submitPath) && req.method() === 'POST')
    const response = page.waitForResponse(res => res.url().endsWith(submitPath))
    await page.getByRole('button', { name: 'Create Reservation' }).click()
    const posted = await request
    const outcome = await (await response).json()
    expect(outcome.error).toBeUndefined()
    await expect(page.getByRole('heading', { name: 'Walk-in reservation created' })).toBeVisible()
    await expect(dialog(page)).toHaveCount(0)
    await expect(page).toHaveURL(dashboard)
    await expect(page.getByText(/· Confirmed/)).toBeVisible()
    const origin = new URL(page.url()).origin
    const replay = await page.request.post(submitPath, { headers: { origin, 'content-type': posted.headers()['content-type'] }, data: posted.postDataBuffer()! })
    expect(replay.status()).toBe(201)
    expect(await replay.json()).toEqual(outcome)
    await expect(arrivals).toHaveText(String(before))
    await expect(page.getByRole('rowheader').filter({ hasText: outcome.reference })).toContainText('Walk-in')
    await page.getByRole('link', { name: 'View Reservation' }).click()
    const details = page.getByRole('dialog', { name: 'Reservation details' })
    await expect(details).toContainText(outcome.reference)
    await expect(details).toContainText('Walk-in reservation')
    await expect(details).toContainText('4 Pax')
    await page.goto('/admin?basis=booking')
    await expect(arrivals).toHaveText(String(before))
    await expect(page.getByRole('rowheader').filter({ hasText: outcome.reference })).toContainText('Walk-in')

    await page.goto(outcome.href)
    const checkIn = details.getByRole('button', { name: 'Check In' })
    if (canArrive) {
      await checkIn.click()
      await page.getByRole('button', { name: 'Record Arrival' }).click()
      await expect(details).toContainText('Checked In')
      await page.goto('/admin?basis=booking')
      await expect(arrivals).toHaveText(String(before + 1))
    } else {
      await expect(checkIn).toHaveCount(0)
    }

    await page.goto('/admin/customers?q=' + encodeURIComponent(name))
    await expect(page.getByText('No online account', { exact: true })).toBeVisible()
    await page.getByRole('link', { name: new RegExp('View details for ' + name) }).click()
    await expect(page.getByRole('dialog')).toContainText(outcome.reference)
    await page.goto('/admin/payment-reviews?q=' + outcome.reference)
    await expect(page.getByText('₱2,500.00', { exact: true }).first()).toBeVisible()
    await page.goto('/admin/reservations?status=history&channel=walk_in&q=' + outcome.reference)
    await expect(page.getByLabel('Source')).toHaveValue('walk_in')
    await expect(page.getByRole('link', { name: 'View details for ' + outcome.reference })).toBeVisible()
    await page.goto('/admin/availability?view=day&facility=1&date=' + day)
    await expect(page.getByRole('button', { name: new RegExp(outcome.reference) }).first()).toBeVisible()
    await page.goto('/admin/analytics?tab=reports&channel=walk_in&range=today')
    await expect(page.getByRole('group', { name: 'Booking channels table' })).toContainText('Walk-in')
    await page.goto('/admin/analytics?tab=reports&report=revenue&channel=walk_in&range=today')
    await expect(page.getByRole('group', { name: 'Verified collections by currency table' })).toContainText('PHP')
    await page.goto('/admin/analytics?tab=reports&report=tourists&channel=walk_in&range=today')
    await expect(page.getByRole('row').filter({ hasText: 'Tourist arrivals (Pax)' })).toBeVisible()
    await page.goto('/admin/audit-log')
    await expect(page.getByText('Walk-in reservation created', { exact: true }).first()).toBeVisible()

    const staffPage = await staff.newPage()
    await staffPage.goto('/admin/reservations?channel=walk_in')
    const bookingPage = staffPage.url()
    await openWalkIn(staffPage)
    await selectCustomer(staffPage, name)
    const overnight = dateOffset(day, 2)
    await visit(staffPage, overnight, 'overnight')
    await expect(amount(staffPage, 'Total reservation charges')).toHaveText('₱3,500.00')
    await expect(staffPage.getByLabel('Payment option').locator('option')).toHaveCount(1)
    await staffPage.getByRole('button', { name: 'Continue', exact: true }).click()
    await staffPage.getByRole('button', { name: 'Create Reservation' }).click()
    await expect(staffPage.getByText(/· Pending approval/)).toBeVisible()
    await expect(dialog(staffPage)).toHaveCount(0)
    await expect(staffPage).toHaveURL(bookingPage)
    await expect(staffPage.getByRole('row').filter({ hasText: name }).first()).toBeVisible()
    const unauthorizedCash = await staff.request.post(submitPath, { headers: { origin }, multipart: { method: 'cash' } })
    expect(unauthorizedCash.status()).toBe(403)

    const viewerPage = await viewer.newPage()
    await viewerPage.goto('/admin')
    await expect(trigger(viewerPage)).toHaveCount(0)
    await viewerPage.goto(path)
    await expect(viewerPage).toHaveURL(/denied=1/)
    expect((await viewer.request.post(submitPath, { headers: { origin }, multipart: { method: 'later' } })).status()).toBe(403)
    expect((await guest.request.post(submitPath, { headers: { origin }, multipart: { method: 'later' } })).status()).toBe(401)

    await page.goto('/admin/reservations')
    await openWalkIn(page)
    await selectCustomer(page, name)
    await visit(page, day)
    await expect(formAlert).toContainText('unavailable for the selected visit')

    await page.getByLabel(/^Arrival date/).fill(dateOffset(overnight, 3))
    await dialog(page).getByRole('button', { name: 'Continue', exact: true }).click()
    await page.getByLabel('Payment option').selectOption('wallet')
    await page.getByLabel(/Transfer amount/).fill('500')
    await page.getByLabel('Transfer reference').fill('WALKIN-' + Date.now())
    await page.getByLabel('Proof of payment').setInputFiles({ name: 'proof.png', mimeType: 'image/png', buffer: sampleProof })
    await expect(amount(page, 'Transfer awaiting verification')).toHaveText('₱500.00')
    await expect(amount(page, 'Remaining balance')).toHaveText('₱2,500.00')
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await page.getByRole('button', { name: 'Create Reservation' }).click()
    await expect(page.getByText(/· Pending approval/)).toBeVisible()

    await openWalkIn(page)
    await selectCustomer(page, name)
    await visit(page, dateOffset(overnight, 5), 'overnight')
    await page.getByLabel('Payment option').selectOption('cash')
    await page.getByLabel(/Actual cash received/).fill('500')
    await expect(amount(page, 'Cash received')).toHaveText('₱500.00')
    await expect(amount(page, 'Remaining balance')).toHaveText('₱3,000.00')
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await page.getByRole('button', { name: 'Create Reservation' }).click()
    await page.getByRole('link', { name: 'View Reservation' }).click()
    await expect(details).toContainText('₱3,000.00')
    await expect(details.getByRole('button', { name: 'Check In' })).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await Promise.all([admin.close(), staff.close(), viewer.close(), guest.close()])
  }
})

test('simultaneous online and walk-in submissions cannot produce two blocking reservations', async ({ browser }) => {
  test.setTimeout(90_000)
  const admin = await browser.newContext({ storageState: adminState })
  const customer = await browser.newContext({ storageState: customerState })
  const clerk = await admin.newPage()
  const visitor = await customer.newPage()
  const day = dateOffset(manilaDate(), 120 + Math.floor(Math.random() * 600))
  try {
    await clerk.goto('/admin/reservations')
    await openWalkIn(clerk)
    await clerk.getByRole('button', { name: 'New walk-in customer' }).click()
    await clerk.getByLabel('First name').fill('Parallel Reception')
    await clerk.getByLabel('Last name').fill('Fixture')
    await clerk.getByLabel('Contact number').fill('0917' + Date.now().toString().slice(-7))
    await clerk.getByLabel('Origin location').selectOption({ index: 1 })
    await clerk.getByRole('button', { name: 'Continue', exact: true }).click()
    await visit(clerk, day)
    await clerk.getByLabel('Payment option').selectOption('cash')
    await clerk.getByLabel(/Actual cash received/).fill('500')
    await expect(amount(clerk, 'Cash received')).toHaveText('₱500.00')
    await clerk.getByRole('button', { name: 'Continue', exact: true }).click()

    await visitor.goto('/customer/facilities/book?facility=1&visit=day_tour&date=' + day)
    await visitor.getByRole('button', { name: 'Continue to review costs' }).click()
    await visitor.getByRole('button', { name: 'Continue to payment' }).click()
    await visitor.getByRole('button', { name: 'Review reservation' }).click()
    await visitor.getByRole('checkbox', { name: 'I accept the reservation policies.' }).check()
    const walkIn = clerk.waitForResponse(response => response.url().endsWith(submitPath))
    const online = visitor.waitForResponse(response => response.url().endsWith('/api/customer/reservations') && response.request().method() === 'POST')
    await Promise.all([
      clerk.getByRole('button', { name: 'Create Reservation' }).click(),
      visitor.getByRole('button', { name: 'Submit reservation' }).click(),
    ])
    const [walkResult, onlineResult] = await Promise.all([walkIn, online])
    expect(walkResult.status()).toBe(201)
    expect((await walkResult.json()).status).toBe('confirmed')
    if (onlineResult.ok()) {
      const { id } = await onlineResult.json()
      await clerk.goto('/admin/reservations?details=' + id)
      const details = clerk.getByRole('dialog', { name: 'Reservation details' })
      await expect(details).toContainText('Cannot be confirmed: schedule conflict')
      await expect(details.getByRole('button', { name: 'Confirm Reservation' })).toBeDisabled()
    } else {
      expect((await onlineResult.json()).error).toMatch(/unavailable/)
    }
  } finally {
    await Promise.all([admin.close(), customer.close()])
  }
})
