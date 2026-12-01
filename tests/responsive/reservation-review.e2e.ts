import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { expectInsideViewport, expectPageFits, viewports } from './viewport'

const adminState = process.env.RESPONSIVE_ADMIN_STATE
const customerState = process.env.RESPONSIVE_CUSTOMER_STATE
const fixturePaths = [
  process.env.RESPONSIVE_CHANGE_BOOKING,
  process.env.RESPONSIVE_EXTENSION_BOOKING,
  process.env.RESPONSIVE_CANCELLATION_BOOKING,
]
const path = '/admin/reservation-requests'
const overnightRequest = process.env.RESPONSIVE_OVERNIGHT_REQUEST_KEY
const detailFixtures = process.env.RESPONSIVE_DETAIL_FIXTURES
const requestFixtures = process.env.RESPONSIVE_REQUEST_CARD_FIXTURES
const emptyCustomerState = process.env.RESPONSIVE_EMPTY_CUSTOMER_STATE

test('reservation details use verified payments and keep links and actions usable across widths', async ({ browser }, info) => {
  test.skip(!customerState || !detailFixtures, 'Use an isolated session and owned reservation detail fixtures.')
  type Fixture = { path: string; id: string; ref: string; pending?: string }
  const fixtures: Record<'pending' | 'unpaid' | 'partial' | 'paid' | 'rejected' | 'private', Fixture> =
    JSON.parse(await readFile(detailFixtures!, 'utf8'))
  const context = await browser.newContext({ storageState: customerState, reducedMotion: 'reduce' })
  try {
    const visitor = await context.newPage()
    await visitor.goto('/customer/reservations?q=' + fixtures.pending.ref)
    await visitor.getByRole('link', { name: 'View Details for ' + fixtures.pending.ref, exact: true }).click()
    await expect(visitor.getByRole('heading', { name: fixtures.pending.ref, exact: true })).toBeVisible()
    await expect(visitor.getByText('Reservation · Pending', { exact: true })).toBeVisible()
    const charges = visitor.getByRole('region', { name: 'Charges & payments' })
    const progress = charges.getByRole('progressbar', { name: 'Payment progress' })
    const nav = visitor.getByRole('navigation', { name: 'Reservation details navigation' })
    await expect(charges.locator('header').first().getByText('Payment under review', { exact: true })).toBeVisible()
    await expect(charges.getByText('Your balance will update once the resort confirms your payment.')).toBeVisible()
    await expect(progress).toHaveAttribute('value', '0')
    await expect(progress).toHaveAccessibleDescription(/down payment.*25%/i)
    await expect(visitor.getByRole('group', { name: 'Visit schedule' })).toContainText('12:00 noon')
    await expect(visitor.getByText('Recorded at check-in', { exact: true })).toBeVisible()
    await expect(visitor.getByText('per night', { exact: true })).toBeVisible()
    const cover = visitor.getByRole('img', { name: 'QA facility cover' })
    await expect(cover).toHaveCSS('object-fit', 'cover')
    await expect.poll(() => cover.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
    const overview = visitor.getByRole('region', { name: fixtures.pending.ref, exact: true })

    for (const viewport of [...viewports, { width: 425, height: 780 }]) {
      await visitor.setViewportSize(viewport)
      await expectPageFits(visitor, `reservation details at ${viewport.width}px`)
      const layout = await visitor.locator('.reservation-detail-grid').evaluate(element => ({
        width: element.getBoundingClientRect().width,
        columns: getComputedStyle(element).gridTemplateColumns.split(' ').length,
      }))
      expect(layout.columns).toBe(layout.width >= 56 * 16 ? 2 : 1)
      expect((await nav.getByRole('link', { name: 'View Payment Details' }).boundingBox())!.height).toBeGreaterThanOrEqual(44)
      if ([375, 768, 1440].includes(viewport.width)) {
        await visitor.locator('.reservation-detail').screenshot({ path: info.outputPath(`reservation-details-${viewport.width}.png`) })
      }
    }
    await visitor.setViewportSize({ width: 320, height: 568 })
    const change = visitor.getByRole('button', { name: 'Request Change', exact: true })
    await change.click()
    await expectInsideViewport(visitor.getByRole('dialog', { name: 'Request Change' }))
    await visitor.keyboard.press('Escape')
    await expect(change).toBeFocused()
    const paymentDetails = nav.getByRole('link', { name: 'View Payment Details' })
    await nav.getByRole('link', { name: 'Back to Reservations' }).focus()
    await visitor.keyboard.press('Tab')
    await expect(paymentDetails).toBeFocused()
    await expect(paymentDetails).toHaveCSS('outline-style', 'solid')
    await paymentDetails.press('Enter')
    await expect(visitor).toHaveURL(/#payment-details$/)
    await expect(charges.getByRole('heading', { name: 'Charges & payments' })).toBeInViewport()
    await charges.getByRole('link', { name: 'View payment', exact: true }).and(
      charges.locator(`a[href$="payment=${fixtures.pending.pending}"]`),
    ).click()
    await expect(visitor.getByRole('dialog', { name: 'Payment details' })).toContainText(fixtures.pending.ref)
    await visitor.goto(fixtures.pending.path)
    await charges.getByRole('link', { name: 'View Payment History' }).click()
    await expect(visitor).toHaveURL(new RegExp(`/customer/payments\\?reservation=${fixtures.pending.id}$`))
    await expect(visitor.getByRole('heading', { name: 'Payment History', exact: true }).first()).toBeVisible()

    for (const [name, percent, balance] of [['unpaid', '0', '₱2,000.00'], ['partial', '20', '₱2,000.00'], ['paid', '100', '₱0.00']] as const) {
      await visitor.goto(fixtures[name].path)
      await expect(progress).toHaveAttribute('value', percent)
      await expect(charges.getByText('Remaining balance', { exact: true }).locator('..')).toContainText(balance)
    }
    await expect(visitor.getByRole('button', { name: 'Request Extension', exact: true })).toBeVisible()
    await expect(visitor.getByRole('button', { name: 'Request Cancellation', exact: true })).toHaveCount(0)
    await visitor.goto(fixtures.unpaid.path)
    await expect(visitor.getByText('No payments recorded yet.')).toBeVisible()
    await expect(visitor.getByText('Photo unavailable', { exact: true })).toHaveCount(1)
    await expect(visitor.getByText('per Day Tour', { exact: true })).toBeVisible()
    await visitor.goto(fixtures.rejected.path)
    await expect(visitor.getByText('Reservation · Rejected', { exact: true })).toBeVisible()
    await expect(visitor.getByText('QA schedule conflict')).toBeVisible()
    await expect(visitor.getByRole('button', { name: /^Request (Change|Cancellation|Extension)$/ })).toHaveCount(0)
    await visitor.goto(fixtures.private.path)
    await expect(visitor.getByRole('heading', { name: 'Reservation unavailable' })).toBeVisible()
    await expect(overview).toHaveCount(0)
  } finally {
    await context.close()
  }
})

test('the overnight request card fits and links to the booking across viewport sizes', async ({ browser }, info) => {
  test.skip(!customerState || !overnightRequest, 'Use an isolated session with a pending multi-night date change.')
  const context = await browser.newContext({ storageState: customerState })
  try {
    const visitor = await context.newPage()
    await visitor.goto('/customer/reservations?tab=requests')
    const card = visitor.locator('.reservation-request-card').and(visitor.locator(`[id="${overnightRequest}"]`))
    await expect(card.getByRole('heading', { name: 'Change Request', exact: true })).toBeVisible()
    const current = card.getByRole('heading', { name: 'Original reservation' }).locator('..')
    const requested = card.getByRole('heading', { name: 'Requested schedule' }).locator('..')
    const twoDates = /^\d{1,2} \w{3} \d{4} – \d{1,2} \w{3} \d{4}$/
    await expect(current.locator('strong')).toHaveText(twoDates)
    await expect(requested.locator('strong')).toHaveText(twoDates)
    expect(await current.locator('strong').innerText()).not.toBe(await requested.locator('strong').innerText())
    await expect(current.locator('small')).toHaveText('2:00 PM – 12:00 noon')
    await expect(requested.locator('small')).toHaveText('2:00 PM – 12:00 noon')
    await expect(card.getByText('Request: Pending Review', { exact: true })).toBeVisible()
    await expect(card.getByText(/^Booking: /)).toBeVisible()
    await expect(card.getByText('Reason for request', { exact: true })).toBeVisible()
    await expect(requested.locator('strong [data-changed="true"]')).toHaveCount(2)
    await expect(requested.locator('small [data-changed="true"]')).toHaveCount(0)
    const arrow = card.locator('.reservation-request-arrow svg')
    const view = card.getByRole('link', { name: /^View Reservation for / })
    for (const viewport of viewports) {
      await visitor.setViewportSize(viewport)
      await expectPageFits(visitor, `request card at ${viewport.width}px`)
      const before = (await current.boundingBox())!
      const after = (await requested.boundingBox())!
      if (viewport.width < 768) {
        expect(after.y).toBeGreaterThan(before.y + before.height)
        await expect(arrow).toHaveCSS('transform', 'matrix(0, 1, -1, 0, 0, 0)')
      } else {
        expect(after.y).toBeCloseTo(before.y, 0)
        expect(after.x).toBeGreaterThan(before.x + before.width)
        await expect(arrow).toHaveCSS('transform', 'none')
      }
      expect((await view.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      if ([320, 768, 1280, 1440].includes(viewport.width)) {
        await card.screenshot({ path: info.outputPath(`request-${viewport.width}.png`) })
      }
    }
    await visitor.setViewportSize({ width: 320, height: 568 })
    await view.focus()
    await expect(view).toHaveCSS('outline-style', 'solid')
    await view.press('Enter')
    await expect(visitor.getByRole('heading', { name: 'Reservation Details' }).first()).toBeVisible()
    await visitor.getByRole('link', { name: 'Back to Requests' }).click()
    await expect(visitor.getByRole('link', { name: /Requests/ }).filter({ has: visitor.locator('.reservation-count') })).toHaveAttribute('aria-current', 'page')
  } finally {
    await context.close()
  }
})

test('request outcomes and the original schedule are independent of the live booking', async ({ browser }, info) => {
  test.skip(!customerState || !requestFixtures || !emptyCustomerState, 'Use isolated approved, rejected, and empty request fixtures.')
  const { approved, rejected, legacy, rejectedExtension } = JSON.parse(await readFile(requestFixtures!, 'utf8')) as {
    approved: { requestKey: string; path: string }
    rejected: { requestKey: string }
    legacy: { requestKey: string }
    rejectedExtension: { requestKey: string }
  }
  const owner = await browser.newContext({ storageState: customerState })
  const other = await browser.newContext({ storageState: emptyCustomerState })
  try {
    const page = await owner.newPage()
    await page.goto('/customer/reservations?tab=requests')
    const tabs = page.getByRole('navigation', { name: 'Reservation views' }).getByRole('link')
    await expect(tabs).toHaveText([/^Current$/, /^History$/, /^Requests/])
    const card = (key: string) => page.locator(`[id="${key}"]`)
    const reviewed = card(approved.requestKey)
    await expect(reviewed.getByText('Request: Approved', { exact: true })).toBeVisible()
    await expect(reviewed.getByText('Booking: Pending', { exact: true })).toBeVisible()
    await expect(reviewed.getByText(/^Reviewed /)).toBeVisible()
    await expect(reviewed.getByRole('heading', { name: 'Original reservation' }).locator('..').locator('strong')).toHaveText('3 Feb 2032')
    const proposal = reviewed.getByRole('heading', { name: 'Requested schedule' }).locator('..')
    await expect(proposal.locator('strong')).toHaveText('4 Feb 2032')
    await expect(proposal.locator('small')).toHaveText('6:00 AM – 5:00 PM')
    await expect(proposal.getByText('Date changed', { exact: true })).toBeVisible()
    await expect(reviewed.getByRole('button')).toHaveCount(0)
    await expect(card(rejected.requestKey).getByText('Request: Rejected', { exact: true })).toBeVisible()
    await expect(card(rejected.requestKey).getByText('Time changed', { exact: true })).toBeVisible()
    await expect(card(legacy.requestKey).getByText('Original schedule unavailable')).toBeVisible()
    await expect(card(legacy.requestKey).getByText(/^Reviewed /)).toHaveCount(0)
    await expect(card(rejectedExtension.requestKey).getByText(/^Reviewed /)).toBeVisible()
    for (const width of [320, 375, 425, 768, 1024, 1440, 1920, 2560]) {
      await page.setViewportSize({ width, height: 900 })
      await expectPageFits(page, `reviewed requests at ${width}px`)
      if ([375, 768, 1440].includes(width)) await reviewed.screenshot({ path: info.outputPath(`approved-${width}.png`) })
    }
    await reviewed.getByRole('link', { name: /^View Reservation for / }).click()
    await expect(page).toHaveURL(new RegExp(approved.path + '(?:\\?|$)'))
    const empty = await other.newPage()
    await empty.goto('/customer/reservations?tab=requests')
    await expect(empty.getByRole('heading', { name: 'No requests yet' })).toBeVisible()
    await expect(empty.locator('.reservation-request-card')).toHaveCount(0)
    await empty.goto(approved.path)
    await expect(empty.getByRole('heading', { name: 'Reservation unavailable' })).toBeVisible()
  } finally {
    await owner.close()
    await other.close()
  }
})

test('pending requests can be edited or withdrawn and stale decisions cannot win', async ({ browser }, info) => {
  const fixtureFile = process.env.RESPONSIVE_REQUEST_LIFECYCLE_FIXTURES
  const staffState = process.env.RESPONSIVE_REQUEST_STAFF_STATE
  test.skip(!fixtureFile || !staffState || !customerState || !emptyCustomerState, 'Use isolated request lifecycle fixtures and accounts.')
  test.setTimeout(90_000)
  const { editRace, reviewRace, withdrawCancellation, editExtension } = JSON.parse(await readFile(fixtureFile!, 'utf8')) as Record<string, string>
  const customer = await browser.newContext({ storageState: customerState, viewport: { width: 320, height: 568 }, hasTouch: true })
  const reviewer = await browser.newContext({ storageState: staffState, viewport: { width: 1440, height: 900 } })
  const other = await browser.newContext({ storageState: emptyCustomerState })
  try {
    const visitor = await customer.newPage()
    const secondTab = await customer.newPage()
    const staff = await reviewer.newPage()
    const requests = '/customer/reservations?tab=requests'
    await visitor.goto(requests)
    const card = (key: string, page = visitor) => page.locator(`[id="${key}"]`)
    const edit = async (key: string) => {
      await visitor.bringToFront()
      await card(key).getByRole('button', { name: 'Edit request' }).click()
      return visitor.getByRole('dialog', { name: 'Edit request' })
    }
    const openReview = async (key: string) => {
      await staff.bringToFront()
      await staff.goto(path + '?q=' + key + '&review=' + key)
      return staff.getByRole('dialog', { name: 'Request details' })
    }

    const cancellation = await edit(withdrawCancellation)
    await expectInsideViewport(cancellation)
    await expect(cancellation.getByLabel('Reason')).toHaveValue('Original cancellation reason')
    await cancellation.getByLabel('Reason').fill('Updated cancellation reason')
    await cancellation.getByRole('button', { name: 'Save changes' }).click()
    await expect(cancellation).toHaveCount(0)
    await expect(card(withdrawCancellation)).toContainText('Updated cancellation reason')
    for (const width of [320, 768, 1440]) {
      await visitor.setViewportSize({ width, height: width === 320 ? 568 : 900 })
      await expectPageFits(visitor, `pending request actions at ${width}px`)
      await card(withdrawCancellation).getByRole('button', { name: 'Withdraw request' }).click()
      const confirm = visitor.getByRole('dialog', { name: 'Withdraw request?' })
      await expectInsideViewport(confirm)
      await expect(confirm).toContainText('This withdraws your request. It does not cancel your reservation.')
      await confirm.screenshot({ path: info.outputPath(`withdraw-${width}.png`) })
      if (width !== 1440) await confirm.getByRole('button', { name: 'Keep request' }).click()
      else {
        await confirm.getByRole('button', { name: 'Withdraw request', exact: true }).click()
        await expect(confirm).toHaveCount(0)
        await expect(card(withdrawCancellation).getByRole('link', { name: /^View Reservation/ })).toBeFocused()
      }
    }
    await visitor.reload()
    await expect(card(withdrawCancellation)).toContainText('Request: Withdrawn')
    await expect(card(withdrawCancellation)).toContainText('Booking: Pending')
    await expect(card(withdrawCancellation).getByRole('button')).toHaveCount(0)
    await expect(card(withdrawCancellation).getByRole('link', { name: /^View Reservation/ })).toBeVisible()

    const extension = await edit(editExtension)
    await expect(extension.getByLabel('Additional hours')).toHaveValue('1')
    await extension.getByLabel('Additional hours').fill('0')
    await extension.getByRole('button', { name: 'Save changes' }).click()
    await expect(extension).toBeVisible()
    expect(await extension.getByLabel('Additional hours').evaluate((input: HTMLInputElement) => input.validity.rangeUnderflow)).toBe(true)
    await extension.getByLabel('Additional hours').fill('2')
    await extension.getByRole('button', { name: 'Save changes' }).click()
    await expect(extension).toHaveCount(0)
    await expect(card(editExtension)).toContainText('+2 hours')
    await card(editExtension).getByRole('button', { name: 'Withdraw request' }).click()
    await visitor.getByRole('dialog').getByRole('button', { name: 'Withdraw request', exact: true }).click()
    await expect(card(editExtension)).toContainText('Request: Withdrawn')

    const oldReview = await openReview(editRace)
    await oldReview.getByRole('button', { name: 'Approve request' }).click()
    const change = await edit(editRace)
    await expect(change.getByLabel('Requested check-in date')).toHaveValue('2032-03-11')
    await change.getByLabel('Requested check-in date').fill('2032-03-12')
    await change.getByLabel('Reason').fill('Customer changed the proposed date')
    await change.getByRole('button', { name: 'Save changes' }).click()
    await expect(change).toHaveCount(0)
    await staff.bringToFront()
    await oldReview.getByRole('button', { name: 'Confirm approval' }).click()
    await expect(oldReview.getByText('The customer updated this request. Review the latest details before deciding.')).toBeVisible()
    await expect(oldReview.getByText('Customer changed the proposed date')).toBeVisible()
    await expect(oldReview.getByRole('button', { name: 'Confirm approval' })).toBeDisabled()
    await expect(card(editRace)).toContainText('Request: Pending Review')
    await visitor.bringToFront()
    await card(editRace).getByRole('button', { name: 'Withdraw request' }).click()
    await visitor.getByRole('dialog').getByRole('button', { name: 'Withdraw request', exact: true }).click()
    await expect(card(editRace)).toContainText('Request: Withdrawn')

    await secondTab.goto(requests)
    await card(reviewRace, secondTab).getByRole('button', { name: 'Withdraw request' }).click()
    const withdrawal = secondTab.getByRole('dialog', { name: 'Withdraw request?' })
    const staleEdit = await edit(reviewRace)
    const decision = await openReview(reviewRace)
    await decision.getByRole('button', { name: 'Reject request' }).click()
    await decision.getByLabel('Reason for rejection').fill('Retain the booked date.')
    await decision.getByRole('button', { name: 'Confirm rejection' }).click()
    await expect(decision.getByRole('status')).toContainText('Rejected')
    await visitor.bringToFront()
    await staleEdit.getByLabel('Reason').fill('This edit lost the race')
    await staleEdit.getByRole('button', { name: 'Save changes' }).click()
    await expect(staleEdit.getByRole('alert')).toContainText('This request is no longer awaiting review.')
    await staleEdit.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(card(reviewRace)).toContainText('Request: Rejected')
    await secondTab.bringToFront()
    await withdrawal.getByRole('button', { name: 'Withdraw request', exact: true }).click()
    await expect(withdrawal.getByRole('alert')).toContainText('This request is no longer awaiting review.')
    await withdrawal.getByRole('button', { name: 'Keep request' }).click()
    await expect(card(reviewRace, secondTab)).toContainText('Request: Rejected')

    const guest = await other.newPage()
    await guest.goto(requests)
    await expect(card(editRace, guest)).toHaveCount(0)
    await expect(guest.getByRole('button', { name: 'Edit request' })).toHaveCount(0)
  } finally {
    await other.close()
    await reviewer.close()
    await customer.close()
  }
})

test('reservation requests follow the customer and administrator workflows', async ({ browser, page }) => {
  test.skip(process.env.RESPONSIVE_REQUEST_WRITES !== '1' || !adminState || !customerState ||
    fixturePaths.some(value => !value), 'Use three eligible bookings in an isolated database.')
  test.setTimeout(90_000)
  const admin = await browser.newContext({ storageState: adminState })
  const adminObserver = await browser.newContext({ storageState: adminState })
  const adminDuplicate = await browser.newContext({ storageState: adminState })
  const customer = await browser.newContext({ storageState: customerState })
  const administrator = await admin.newPage()
  const observer = await adminObserver.newPage()
  const visitor = await customer.newPage()
  await visitor.setViewportSize({ width: 390, height: 844 })

  async function submit(booking: string, kind: string) {
    await visitor.goto(booking)
    await visitor.getByRole('button', { name: 'Request ' + kind }).click()
    const form = visitor.getByRole('dialog')
    if (kind === 'Change') await form.getByLabel('Requested Pax').fill('1')
    if (kind === 'Extension') await form.getByLabel('Additional hours').fill('1')
    await form.getByLabel('Reason').fill(`Isolated browser test for ${kind.toLowerCase()}`)
    await form.getByRole('button', { name: 'Submit request' }).click()
    await expect(visitor).toHaveURL(/tab=requests&saved=/)
    return new URL(visitor.url()).searchParams.get('saved')!
  }

  async function openReview(target: Page, reference: string) {
    await target.goto(path + '?q=' + reference + '&status=pending')
    await target.getByRole('link', { name: 'Review ' + reference }).click()
    const dialog = target.getByRole('dialog', { name: 'Request details' })
    await expectInsideViewport(dialog)
    return dialog
  }

  try {
    await page.goto(path)
    await expect(page).toHaveURL(/\/sign-in/)
    await visitor.goto(path)
    await expect(visitor).toHaveURL(/\/sign-in/)
    const [changeBooking, extensionBooking, cancellationBooking] = fixturePaths as string[]
    await observer.goto(path + '?status=pending')
    const requestsTab = observer.getByRole('navigation', { name: 'Reservation sections' }).getByRole('link', { name: 'Requests' })
    const pendingRequests = async () => Number((await requestsTab.getAttribute('aria-description'))?.split(' ')[0] ?? 0)
    const before = await pendingRequests()
    const observerDocument = await observer.evaluate(() => performance.timeOrigin)
    async function expectQueued(reference: string) {
      await observer.bringToFront()
      await expect(observer.getByRole('link', { name: 'Review ' + reference })).toBeVisible({ timeout: 12_000 })
      await expect.poll(pendingRequests).toBe(before + 1)
    }
    async function expectReviewed(reference: string) {
      await observer.bringToFront()
      await expect(observer.getByRole('link', { name: 'Review ' + reference })).toHaveCount(0)
      await expect.poll(pendingRequests).toBe(before)
    }
    const change = await submit(changeBooking, 'Change')
    const customerChange = visitor.locator(`[id="${change}"]`)
    const currentPax = await customerChange.locator('.reservation-request-pax').innerText()
    const customerDocument = await visitor.evaluate(() => performance.timeOrigin)
    await expect(customerChange.getByText('Request: Pending Review', { exact: true })).toBeVisible()
    await expect(customerChange.locator('.reservation-request-proposal')).toContainText('1 Pax')
    await expect(customerChange.locator('.reservation-request-reason p')).toHaveText('Isolated browser test for change')
    await expectQueued(change)
    const dialog = await openReview(administrator, change)
    await expect(dialog.getByRole('heading', { name: 'Current reservation' }).locator('..')).not.toContainText('1 Pax')
    await expect(dialog.getByRole('heading', { name: 'Requested changes' }).locator('..')).toContainText('1 Pax')
    const otherAdmin = await adminDuplicate.newPage()
    await otherAdmin.goto(administrator.url())
    const duplicate = otherAdmin.getByRole('dialog', { name: 'Request details' })
    await expectInsideViewport(duplicate)
    await duplicate.getByRole('button', { name: 'Approve request' }).click()
    await dialog.getByRole('button', { name: 'Approve request' }).click()
    await dialog.getByRole('button', { name: 'Cancel decision' }).click()
    await expect(dialog.getByRole('button', { name: 'Approve request' })).toBeEnabled()
    await dialog.getByRole('button', { name: 'Approve request' }).click()
    await dialog.getByRole('button', { name: 'Confirm approval' }).click()
    await expect(dialog.getByRole('status')).toContainText('Approved')
    await expect(dialog.getByRole('heading', { name: 'Current reservation' }).locator('..')).toContainText('1 Pax')
    await visitor.bringToFront()
    await expect(customerChange.getByText('Request: Approved', { exact: true })).toBeVisible()
    await expect(customerChange.getByText('Booking: Pending', { exact: true })).toBeVisible()
    await expect(customerChange.locator('.reservation-request-pax')).toHaveText(currentPax)
    expect(await visitor.evaluate(() => performance.timeOrigin)).toBe(customerDocument)
    await expectReviewed(change)
    await duplicate.getByRole('button', { name: 'Confirm approval' }).click()
    await expect(duplicate.getByText('This request is no longer awaiting review.')).toBeVisible()

    const extension = await submit(extensionBooking, 'Extension')
    const customerExtension = visitor.locator(`[id="${extension}"]`)
    const previousCheckOut = await customerExtension.getByRole('heading', { name: 'Current check-out' }).locator('..').locator('small').innerText()
    await expect(customerExtension.getByRole('heading', { name: 'Requested check-out' }).locator('..')).toContainText('+1 hour')
    await expect(customerExtension.locator('.reservation-request-reason p')).toHaveText('Isolated browser test for extension')
    await expectQueued(extension)
    await administrator.setViewportSize({ width: 390, height: 844 })
    const extensionDialog = await openReview(administrator, extension)
    await expect(extensionDialog.getByText(/Extension charge .*100\.00/)).toBeVisible()
    await extensionDialog.getByRole('button', { name: 'Approve request' }).click()
    await extensionDialog.getByRole('button', { name: 'Confirm approval' }).click()
    await expect(extensionDialog.getByRole('status')).toContainText('Approved')
    await visitor.bringToFront()
    await expect(customerExtension.getByRole('heading', { name: 'Original check-out' }).locator('..').locator('small')).toHaveText(previousCheckOut)
    await expectReviewed(extension)
    await expectPageFits(administrator, 'mobile review')

    const cancellation = await submit(cancellationBooking, 'Cancellation')
    const customerCancellation = visitor.locator(`[id="${cancellation}"]`)
    await expect(customerCancellation.getByText('Requested cancellation', { exact: true })).toBeVisible()
    await expect(customerCancellation.locator('.reservation-request-comparison')).toHaveCount(0)
    await expectQueued(cancellation)
    const cancellationDialog = await openReview(administrator, cancellation)
    await cancellationDialog.getByRole('button', { name: 'Reject request' }).click()
    const reject = cancellationDialog.getByRole('button', { name: 'Confirm rejection' })
    await expect(reject).toBeDisabled()
    await cancellationDialog.getByLabel('Reason for rejection').fill('Retain the existing fixture booking.')
    await reject.click()
    await expect(cancellationDialog.getByRole('status')).toContainText('Retain the existing fixture booking.')
    await expectReviewed(cancellation)
    await expect(cancellationDialog.getByRole('heading', { name: 'Current reservation' }).locator('..')).toContainText('Pending')
    await visitor.goto('/customer/reservations?tab=requests')
    await expect(visitor.getByText('Request: Approved', { exact: true }).first())
      .toHaveCSS('background-color', 'rgb(226, 240, 223)')
    await expect(visitor.getByText('Request: Rejected', { exact: true }).first())
      .toHaveCSS('background-color', 'rgb(253, 232, 231)')

    const approvedCancellation = await submit(cancellationBooking, 'Cancellation')
    const approvedCancellationDialog = await openReview(administrator, approvedCancellation)
    await approvedCancellationDialog.getByRole('button', { name: 'Approve request' }).click()
    await approvedCancellationDialog.getByRole('button', { name: 'Confirm approval' }).click()
    await expect(approvedCancellationDialog.getByRole('status')).toContainText('Approved')
    await expect(approvedCancellationDialog.getByRole('heading', { name: 'Current reservation' }).locator('..')).toContainText('Cancelled')
    await expect(observer).toHaveURL(/status=pending$/)
    expect(await observer.evaluate(() => performance.timeOrigin)).toBe(observerDocument)

    await administrator.goto(path)
    await administrator.getByLabel('Search requests').fill(extension)
    await administrator.getByRole('group', { name: 'Review status' }).getByRole('button', { name: 'Approved' }).click()
    const extensionFilter = administrator.getByRole('group', { name: 'Request type' }).getByRole('button', { name: 'Extension', exact: true })
    await extensionFilter.click()
    await expect(administrator).toHaveURL(new RegExp(`q=${extension}&status=approved&type=extension$`))
    await expect(administrator.getByRole('link', { name: 'View details for ' + extension })).toBeVisible()
    await expect(extensionFilter).toHaveAttribute('aria-pressed', 'true')
    await administrator.getByRole('button', { name: 'Clear All' }).click()
    await expect(extensionFilter).toHaveAttribute('aria-pressed', 'false')
  } finally {
    await customer.close()
    await adminDuplicate.close()
    await adminObserver.close()
    await admin.close()
  }
})
