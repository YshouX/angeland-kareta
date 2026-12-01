import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { expectInsideViewport, expectPageFits, viewports } from './viewport'

const customerState = process.env.RESPONSIVE_CUSTOMER_STATE
const facilityPath = process.env.RESPONSIVE_FACILITY_PATH
const reservationPath = process.env.RESPONSIVE_RESERVATION_PATH
const sidebarMin = 1024
const customerViewports = [...viewports, { width: 425, height: 823 }, { width: 1023, height: 768 }, { width: 1140, height: 800 }]
const dashboardWidths = [320, 390, 768, 1023, 1024, 1140, 1280, 1440, 1920]

test.skip(!customerState, 'Set RESPONSIVE_CUSTOMER_STATE for an isolated customer session.')
test.use({ storageState: customerState })

async function expectDashboardPlacement(page: Page) {
  const { width, cards } = await page.locator('.customer-dashboard-region').evaluate(region => ({
    width: region.clientWidth,
    cards: Array.from(region.querySelector('.customer-dashboard')!.children, card => {
      const { left, top, right, bottom, width } = card.getBoundingClientRect()
      const name = [...card.classList].find(value => value !== 'customer-panel' && value !== 'customer-list')
      return { name, left, top, right, bottom, width }
    }),
  }))
  expect(cards.map(card => card.name)).toEqual([
    'customer-next', 'customer-balance', 'customer-reservations', 'customer-requests', 'customer-payments',
  ])
  const [next, balance, reservations, requests, payments] = cards
  if (width >= 1088) {
    expect(next.width / balance.width).toBeCloseTo(2, 1)
    for (const [left, right] of [[next, balance], [reservations, requests]]) {
      expect(left.top).toBeCloseTo(right.top, 0)
      expect(left.bottom).toBeCloseTo(right.bottom, 0)
      expect(left.right).toBeLessThan(right.left)
    }
    expect(payments.left).toBeCloseTo(next.left, 0)
    expect(payments.right).toBeCloseTo(balance.right, 0)
    expect(reservations.top).toBeGreaterThan(next.bottom)
    expect(payments.top).toBeGreaterThan(requests.bottom)
  } else {
    for (const [index, card] of cards.entries()) {
      expect(card.width).toBeCloseTo(next.width, 0)
      if (index) expect(card.top).toBeGreaterThan(cards[index - 1].bottom)
    }
  }
}

test('dashboard balance and requests link to the selected records and the preview keeps keyboard focus', async ({ browser, page }, info) => {
  const fixtureFile = process.env.RESPONSIVE_DASHBOARD_FIXTURES
  test.skip(!fixtureFile, 'Use isolated customer dashboard fixtures and storage states.')
  const fixtures = JSON.parse(await readFile(fixtureFile!, 'utf8')) as {
    balance: { ref: string; path: string }; overnight: { ref: string };
    extension: { ref: string; path: string }; change: { ref: string; path: string }; cancellation: { ref: string; path: string }
    emptyState: string; unavailableState: string
  }
  await page.goto('/customer')
  const balance = page.getByRole('region', { name: 'Remaining balance' })
  const requests = page.getByRole('region', { name: 'Pending Requests' })
  const payment = balance.getByRole('link', { name: 'View Payment Details' })
  await expect(balance).toContainText('₱2,000.00')
  await expect(balance).toContainText(fixtures.balance.ref)
  await expect(balance).toContainText('Confirmed payments: ₱500.00')
  await expect(balance).toContainText('Payment under review')
  await expect(balance).toContainText('Cash payment due at the resort')
  await expect(payment).toHaveAttribute('href', fixtures.balance.path + '#payment-details')
  await expect(requests).toContainText('Extension Request')
  await expect(requests).toContainText('Pending Review')
  await expect(requests).toContainText('Proposed departure')
  await expect(requests).toContainText('7:00 PM')
  await expect(requests).toContainText('+2 hours')

  const trigger = page.getByRole('button', { name: 'View Reservation ' + fixtures.balance.ref, exact: true })
  const preview = page.getByRole('dialog', { name: 'Reservation ' + fixtures.balance.ref, exact: true })
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    await expectPageFits(page, `dashboard at ${viewport.width}px`)
    await expectDashboardPlacement(page)
    if (viewport.width === 1024) await expect(page.locator('.customer-sidebar')).toBeVisible()
    for (const control of [payment, requests.getByRole('button', { name: /^View Request / })]) {
      expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    }
    await trigger.focus()
    await trigger.press('Enter')
    await expectInsideViewport(preview)
    const close = preview.getByRole('button', { name: 'Close' })
    await expect(close).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(close).toBeFocused()
    await expect(preview).toContainText('Booking: Confirmed')
    await expect(preview).toContainText('Day Tour')
    await expect(preview.locator('dl').filter({ hasText: 'Arrival' })).toContainText('1 Jan 2032')
    await expect(preview.locator('dl').filter({ hasText: 'Arrival' })).toContainText('6:00 AM')
    await expect(preview.locator('dl').filter({ hasText: 'Departure' })).toContainText('5:00 PM')
    if ([320, 768, 1024, 1440].includes(viewport.width)) {
      await preview.screenshot({ path: info.outputPath(`dashboard-preview-${viewport.width}.png`) })
    }
    await page.keyboard.press('Escape')
    await expect(trigger).toBeFocused()
    if ([320, 768, 1024, 1440].includes(viewport.width)) {
      await requests.screenshot({ path: info.outputPath(`dashboard-request-${viewport.width}.png`) })
    }
  }
  await page.setViewportSize({ width: 568, height: 260 })
  await trigger.focus()
  await trigger.press('Enter')
  await expectInsideViewport(preview)
  await expectInsideViewport(preview.getByRole('button', { name: 'Close' }))
  await page.keyboard.press('Escape')

  await page.setViewportSize({ width: 320, height: 568 })
  for (const title of ['Recent Reservations', 'Recent Payments']) {
    const card = page.locator('.customer-list').filter({ has: page.getByRole('heading', { name: title, exact: true }) })
    const viewAll = card.getByRole('button', { name: 'View All', exact: true })
    await viewAll.press('Enter')
    const list = page.getByRole('dialog', { name: title, exact: true })
    await expect(list.getByRole('button', { name: /^View Details / }).first()).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(viewAll).toBeFocused()
  }

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'View Details ' + fixtures.overnight.ref, exact: true }).click()
  const overnight = page.getByRole('dialog', { name: 'Reservation ' + fixtures.overnight.ref })
  await expect(overnight).toContainText('Overnight')
  await expect(overnight.locator('dl').filter({ hasText: 'Arrival' })).toContainText('20 Jan 2032')
  await expect(overnight.locator('dl').filter({ hasText: 'Departure' })).toContainText('23 Jan 2032')
  await expect(overnight).toContainText('12:00 noon')
  await page.keyboard.press('Escape')
  const recentPayments = page.locator('.customer-payments')
  await recentPayments.getByRole('button', { name: /^View Details / }).first().click()
  await expect(page.getByRole('dialog', { name: 'Payment details', exact: true })).toContainText(fixtures.balance.ref)
  await page.keyboard.press('Escape')

  await requests.getByRole('button', { name: 'View Request ' + fixtures.extension.ref, exact: true }).click()
  const extension = page.getByRole('dialog', { name: 'Extension Request' })
  await expect(extension.getByRole('link', { name: 'View Reservation' })).toHaveAttribute('href', fixtures.extension.path + '?tab=requests')
  await page.keyboard.press('Escape')
  await requests.getByRole('button', { name: 'More requests', exact: true }).click()
  const more = page.getByRole('dialog', { name: 'Other pending requests' })
  await expect(more.getByRole('link', { name: 'All Requests' })).toHaveAttribute('href', '/customer/reservations?tab=requests')
  for (const [title, record, text] of [
    ['Change Request', fixtures.change, 'Requested change'],
    ['Cancellation Request', fixtures.cancellation, 'Requested cancellation'],
  ] as const) {
    const detail = more.getByRole('article').filter({ hasText: record.ref })
    await expect(detail.getByRole('heading', { name: title, exact: true })).toBeVisible()
    await expect(detail).toContainText(text)
    await expect(detail.getByRole('link', { name: 'View Reservation' })).toHaveAttribute('href', record.path + '?tab=requests')
  }
  await page.keyboard.press('Escape')
  await payment.click()
  await expect(page).toHaveURL(url => url.pathname === fixtures.balance.path && url.hash === '#payment-details')
  await expect(page.getByRole('region', { name: 'Charges & payments' })).toContainText('₱2,000.00')

  for (const [selector, destination] of [['.customer-reservations', '/customer/reservations'], ['.customer-payments', '/customer/payments']]) {
    await page.goto('/customer')
    await page.locator(selector).getByRole('link', { name: 'View All', exact: true }).click()
    await expect(page).toHaveURL(url => url.pathname === destination)
  }
  await page.goto('/customer')
  await page.getByRole('link', { name: 'Book a Visit', exact: true }).click()
  await expect(page).toHaveURL(url => url.pathname === '/customer/facilities')

  for (const [state, expectation] of [[fixtures.emptyState, 'No remaining balance'], [fixtures.unavailableState, 'Balance unavailable']]) {
    const context = await browser.newContext({ storageState: state })
    try {
      const visitor = await context.newPage()
      await visitor.setViewportSize({ width: 1440, height: 900 })
      await visitor.goto('/customer')
      const ownBalance = visitor.getByRole('region', { name: 'Remaining balance' })
      await expect(ownBalance).toContainText(expectation)
      await expect(ownBalance).not.toContainText('₱0')
      await expect(visitor.getByRole('region', { name: 'Pending Requests' })).toContainText('You have no requests awaiting review.')
      await expectDashboardPlacement(visitor)
      await visitor.goto(fixtures.balance.path + '#payment-details')
      await expect(visitor.getByRole('heading', { name: 'Reservation unavailable' })).toBeVisible()
    } finally {
      await context.close()
    }
  }
})

for (const viewport of customerViewports) {
  test.describe(`${viewport.width}px`, () => {
    test.use({ viewport, isMobile: viewport.width < 768, hasTouch: viewport.width < 1280 })

    test('customer pages fit and retain accessible navigation', async ({ page }, info) => {
      const routes = [
        ['/customer', 'Next Visit'],
        ['/customer/facilities', 'Facilities'],
        ['/customer/reservations', 'Reservations'],
        ['/customer/payments', 'Payment History'],
        ['/customer/account?edit=1', 'Personal details'],
      ]
      if (facilityPath) routes.push([facilityPath, 'Facility Rates'])
      if (reservationPath) routes.push([reservationPath, 'Reservation Details'])

      for (const [path, heading] of routes) {
        await page.goto(path)
        await expect(page.getByRole('heading', { name: heading, exact: true }).first()).toBeVisible()
        await expectPageFits(page, path)
        if (path === '/customer' && dashboardWidths.includes(viewport.width)) {
          await page.screenshot({ path: info.outputPath('dashboard.png'), fullPage: true })
          for (const records of await page.locator('.customer-dashboard .customer-list').all()) {
            const table = records.locator('table')
            if (await table.count()) {
              const workspaceWidth = await page.locator('.customer-dashboard-region').evaluate(element => element.clientWidth)
              if (workspaceWidth >= 736) await expect(table).toBeVisible()
              else await expect(records.locator('.customer-mobile-records')).toBeVisible()
            }
          }
          for (const table of await page.locator('.customer-dashboard .customer-table:visible').all()) {
            expect(await table.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1)
            for (const label of await table.locator('th, .customer-badge, .customer-detail-link').all()) {
              const lineCount = await label.evaluate(element => {
                const text = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
                const range = document.createRange()
                const lines = new Set<number>()
                for (let node = text.nextNode(); node; node = text.nextNode()) {
                  if (!node.textContent?.trim()) continue
                  range.selectNodeContents(node)
                  for (const rect of range.getClientRects()) if (rect.width) lines.add(rect.top)
                }
                return lines.size
              })
              expect(lineCount, await label.innerText()).toBe(1)
            }
          }
        }
        if (path === '/customer' && viewport.width < sidebarMin) {
          await expect(page.locator('.customer-bottom-nav')).toBeVisible()
          await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
          const lastCard = (await page.locator('.customer-dashboard > :last-child').boundingBox())!
          const spotlight = (await page.locator('.customer-bottom-spotlight .customer-bottom-icon').boundingBox())!
          expect(lastCard.y + lastCard.height).toBeLessThan(spotlight.y - 4)
        }
      }

      const nav = page.getByRole('navigation', { name: 'Customer navigation' })
      await expect(nav.getByRole('link')).toHaveCount(5)
      if (viewport.width < sidebarMin) {
        await expect(page.locator('.customer-sidebar')).toBeHidden()
        await expect(page.getByRole('link', { name: 'Reserba Angeland home' })).toBeVisible()
        for (const link of await nav.getByRole('link').all()) {
          await expectInsideViewport(link)
          expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44)
        }
      } else {
        await expect(page.locator('.customer-bottom-nav')).toBeHidden()
        await expect(page.locator('.customer-sidebar')).toBeVisible()
      }

      const notifications = page.getByRole('button', { name: 'Notifications' })
      await notifications.click()
      await expectInsideViewport(page.getByRole('dialog', { name: 'Notifications' }))
      await page.keyboard.press('Escape')
      await expect(notifications).toBeFocused()
      const account = page.getByRole('button', { name: 'Account menu' })
      await account.click()
      await expectInsideViewport(page.getByRole('dialog', { name: 'Account menu' }))
      await page.keyboard.press('Escape')
      await expect(account).toBeFocused()
    })

    if ([320, 360, 375, 390, 425, 768, 1024, 1280, 1440, 1920, 2560].includes(viewport.width)) {
      test('Next Visit fits and opens the reservation and booking actions', async ({ page }, info) => {
        await page.goto('/customer')
        const card = page.getByRole('region', { name: 'Next Visit' })
        await expect(card).toBeVisible()
        const view = card.getByRole('button', { name: /^View Reservation / })
        const book = card.getByRole('link', { name: 'Book a Visit' })
        await expect(book).toHaveAttribute('href', '/customer/facilities')
        expect((await book.boundingBox())!.height).toBeGreaterThanOrEqual(44)
        await expectPageFits(page, 'Next Visit card')

        if (await view.count()) {
          const media = card.locator('.customer-next-media')
          const photo = media.getByRole('img')
          if (await photo.count()) {
            await expect(photo).toHaveCSS('opacity', '1')
            await expect(photo).toHaveCSS('object-fit', 'cover')
            const imageBox = (await photo.boundingBox())!
            const frameBox = (await media.boundingBox())!
            expect(imageBox.width).toBeCloseTo(frameBox.width, 0)
            expect(imageBox.height).toBeCloseTo(frameBox.height, 0)
          }
          await expect(media.locator('.customer-next-pax')).toHaveText(/^\d+ Pax$/)
          const status = card.locator('.customer-badge')
          await expect(status).toHaveText(/^(Confirmed|Checked In)$/)
          await expect(status).toHaveAttribute('data-tone', (await status.innerText()) === 'Confirmed' ? 'success' : 'active')
          const photoBox = (await media.boundingBox())!
          const contentBox = (await card.locator('.customer-next-info').boundingBox())!
          const bounds = (await card.boundingBox())!
          if (viewport.width < 768) {
            expect(photoBox.y + photoBox.height).toBeCloseTo(contentBox.y, 0)
            expect(photoBox.width).toBeCloseTo(contentBox.width, 0)
            expect(photoBox.height / photoBox.width).toBeCloseTo(9 / 16, 2)
          } else {
            expect(photoBox.x + photoBox.width).toBeCloseTo(contentBox.x, 0)
            expect(photoBox.height).toBeCloseTo(contentBox.height, 0)
            expect(photoBox.width / (bounds.width - 2)).toBeCloseTo(viewport.width < 1024 ? .32 : .36, 2)
          }
          await expect(card.getByText('Arrival', { exact: true })).toBeVisible()
          await expect(card.getByText('Departure', { exact: true })).toBeVisible()
          const viewBox = (await view.boundingBox())!
          const bookBox = (await book.boundingBox())!
          expect(viewBox.height).toBeGreaterThanOrEqual(44)
          if (viewport.width === 320) expect(bookBox.y).toBeGreaterThanOrEqual(viewBox.y + viewBox.height)
          if (viewport.width === 425) expect(bookBox.y).toBeCloseTo(viewBox.y, 0)
          await card.screenshot({ path: info.outputPath('next-visit.png') })

          const reference = (await view.getAttribute('aria-label'))!.slice('View Reservation '.length)
          const facility = await card.locator('h3').innerText()
          const pax = await media.locator('.customer-next-pax').innerText()
          const statusLabel = await status.innerText()
          const times = await card.locator('.customer-schedule-full small').allTextContents()
          await expect(card.locator('.customer-secondary')).toContainText(reference + ' · ')
          await view.focus()
          await expect(view).toHaveCSS('outline-style', 'solid')
          await view.press('Enter')
          const dialog = page.getByRole('dialog', { name: 'Reservation ' + reference })
          await expect(dialog).toContainText(facility)
          await expect(dialog).toContainText(pax)
          await expect(dialog.locator('.customer-badge')).toHaveText(statusLabel)
          for (const time of times) await expect(dialog).toContainText(time)
          await page.keyboard.press('Escape')
          await expect(view).toBeFocused()
        } else {
          await expect(card).toContainText('You have no upcoming confirmed visits.')
          await expect(card.locator('.customer-next-media')).toHaveCount(0)
        }

        if (viewport.width < sidebarMin) {
          await book.evaluate(button => button.scrollIntoView({ block: 'center', behavior: 'instant' }))
          const spotlight = (await page.locator('.customer-bottom-spotlight .customer-bottom-icon').boundingBox())!
          const action = (await book.boundingBox())!
          expect(action.y + action.height).toBeLessThan(spotlight.y)
          await book.tap()
        } else {
          await book.press('Enter')
        }
        await expect(page).toHaveURL(/\/customer\/facilities$/)
        await expect(page.getByRole('heading', { name: 'Facilities', exact: true }).first()).toBeVisible()
      })
    }

    if ([320, 375, 390, 430, 768, 820, 1023].includes(viewport.width)) {
      test('bottom navigation keeps its spotlight as the active route changes', async ({ page }, info) => {
        await page.goto('/customer')
        const nav = page.locator('.customer-bottom-nav')
        await expect(nav).toBeVisible()
        const spotlight = nav.getByRole('link', { name: 'Reservations' }).locator('.customer-bottom-icon')
        const bar = (await nav.boundingBox())!
        const circle = (await spotlight.boundingBox())!
        expect(circle.width).toBe(circle.height)
        expect(circle.x + circle.width / 2).toBeCloseTo(bar.x + bar.width / 2, 0)
        expect(circle.y).toBeLessThan(bar.y)

        const items = [
          ['Home', '/customer'], ['Facilities', '/customer/facilities'],
          ['Reservations', '/customer/reservations'], ['Payments', '/customer/payments'],
          ['Account', '/customer/account'],
        ]
        await expect(nav.getByRole('link')).toHaveText(items.map(([label]) => label))
        await expect(nav.locator('[aria-current="page"]')).toHaveText('Home')
        const inactiveSpotlight = await spotlight.evaluate(element => getComputedStyle(element).boxShadow)
        if ([320, 820].includes(viewport.width)) {
          await page.screenshot({ path: info.outputPath('bottom-navigation.png') })
        }
        for (const [label, path] of [...items.slice(1), items[0]]) {
          const link = nav.getByRole('link', { name: label, exact: true })
          expect((await link.boundingBox())!.width).toBeGreaterThanOrEqual(44)
          if (label === 'Reservations') {
            await link.focus()
            await expect(link).toBeFocused()
            await link.press('Enter')
          } else if (label === 'Home') {
            // The Next.js dev indicator can cover the center of this link on a phone.
            await link.tap({ position: { x: 8, y: 8 } })
          } else {
            await link.tap()
          }
          await expect(page).toHaveURL(url => url.pathname === path)
          await expect(nav.locator('[aria-current="page"]')).toHaveText(label)
          await expect(spotlight).toBeVisible()
          expect((await spotlight.boundingBox())!.y).toBeCloseTo(circle.y, 0)
          if (label === 'Reservations') {
            await expect.poll(() => spotlight.evaluate(element => getComputedStyle(element).boxShadow)).not.toBe(inactiveSpotlight)
          }
          await expectPageFits(page, path)
        }
      })
    }
  })
}

test.describe('mobile forms and sheets', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('booking keeps its dates through rotation', async ({ page }, info) => {
    test.skip(!facilityPath, 'Set RESPONSIVE_FACILITY_PATH to an available bookable fixture.')
    await page.goto(facilityPath!)
    await page.getByRole('link', { name: 'Book Now', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Visit Details' })).toBeVisible()
    await page.getByRole('button', { name: 'Next month' }).click()
    const day = page.locator('button[data-calendar-day]:enabled').first()
    const date = await day.getAttribute('data-calendar-day')
    await day.click()
    const arrival = page.locator('button[data-calendar-day="' + date + '"]')
    await page.setViewportSize({ width: 844, height: 390 })
    await expect(arrival).toHaveAttribute('aria-pressed', 'true')
    await expectPageFits(page, 'booking in phone landscape')
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(arrival).toHaveAttribute('aria-pressed', 'true')
    const review = page.getByRole('button', { name: 'Continue to review costs' })
    await review.evaluate(button => button.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await expectInsideViewport(review)
    const bar = page.getByRole('navigation', { name: 'Customer navigation' })
    const button = (await review.boundingBox())!
    expect(button.y + button.height).toBeLessThan((await bar.boundingBox())!.y)
    await expectPageFits(page, 'booking visit details in phone portrait')
    await page.screenshot({ path: info.outputPath('booking-visit-details.png') })
    await review.click()
    await expect(page.getByRole('heading', { name: 'Review costs' })).toBeVisible()
  })

  test('account Save remains reachable at keyboard height', async ({ page }) => {
    await page.goto('/customer/account?edit=1')
    const firstName = page.getByLabel('First name')
    await firstName.fill('Responsive check')
    await page.setViewportSize({ width: 390, height: 410 })
    await page.evaluate(() => { document.documentElement.style.fontSize = '125%' })
    await expect(firstName).toBeFocused()
    await expect(firstName).toHaveValue('Responsive check')
    const save = page.getByRole('button', { name: 'Save changes' })
    await save.evaluate(control => control.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await expectInsideViewport(save)
    const button = (await save.boundingBox())!
    const bar = (await page.getByRole('navigation', { name: 'Customer navigation' }).boundingBox())!
    expect(button.y + button.height).toBeLessThan(bar.y)
    await expectPageFits(page, 'account with simulated keyboard')
  })

  test('navigation and reservation filters work by keyboard', async ({ page }) => {
    await page.goto('/customer')
    await expect(page.getByRole('link', { name: 'Book a Visit' })).toBeVisible()
    const reservations = page.getByRole('navigation', { name: 'Customer navigation' }).getByRole('link', { name: 'Reservations' })
    await reservations.focus()
    await reservations.press('Enter')
    await expect(page).toHaveURL(/\/customer\/reservations$/)
    await expect(reservations).toHaveAttribute('aria-current', 'page')
    const filters = page.getByRole('button', { name: /filter/i }).first()
    await filters.press('Enter')
    await expectInsideViewport(page.getByRole('dialog'))
    await page.keyboard.press('Escape')
    await expect(filters).toBeFocused()
  })

  test('payment details stay centered and return to transaction history', async ({ page }, info) => {
    await page.goto('/customer/payments')
    const details = page.getByRole('link', { name: /^View Details for / }).first()
    await details.click()
    const dialog = page.getByRole('dialog', { name: 'Payment details' })
    const close = dialog.getByRole('button', { name: 'Close payment details' })
    const body = dialog.locator('.payment-panel-content')
    await expect(close).toBeFocused()
    await expect(page.locator('body')).toHaveAttribute('data-scroll-locked', /.+/)

    for (const viewport of [...viewports, { width: 425, height: 823 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport)
      await expectInsideViewport(dialog)
      await expectInsideViewport(close)
      expect(await body.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1)
      await expect.poll(() => dialog.evaluate(element => {
        const box = element.getBoundingClientRect()
        return Math.max(Math.abs(box.x + box.width / 2 - innerWidth / 2), Math.abs(box.y + box.height / 2 - innerHeight / 2))
      })).toBeLessThanOrEqual(1)
      const box = (await dialog.boundingBox())!
      expect(box.width).toBeLessThanOrEqual(608)
      expect(box.width).toBeLessThanOrEqual(viewport.width - 24)
      expect(box.height).toBeLessThanOrEqual(viewport.height - 23)
      if ([375, 768, 1440].includes(viewport.width)) {
        await page.screenshot({ path: info.outputPath(`payment-details-${viewport.width}.png`), animations: 'disabled' })
      }
    }

    await page.setViewportSize({ width: 320, height: 300 })
    await expect.poll(() => body.evaluate(element => {
      element.scrollTop = element.scrollHeight
      return element.scrollTop
    })).toBeGreaterThan(0)
    await expectInsideViewport(close)
    await close.click()
    await expect(dialog).toHaveCount(0)
    await expect(page.locator('#payment-list-start')).toBeFocused()
    await expect(page.locator('body')).not.toHaveAttribute('data-scroll-locked', /.+/)

    await details.click()
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Shift+Tab')
    await expect.poll(() => dialog.evaluate(element => element.contains(document.activeElement))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(page.locator('#payment-list-start')).toBeFocused()
    await expectPageFits(page, 'payment transactions')
  })

  test('payment views and outstanding balance cards adapt without overflow', async ({ page }, info) => {
    await page.goto('/customer/payments')
    const views = page.getByRole('navigation', { name: 'Payment views' })
    const balances = views.getByRole('link', { name: 'Remaining balances' })
    const transactions = views.getByRole('link', { name: 'Payments' })
    await expect(transactions).toHaveAttribute('aria-current', 'page')
    await balances.press('Enter')
    await expect(balances).toHaveAttribute('aria-current', 'page')

    const cards = page.locator('.payment-balance-card')
    for (const viewport of [...viewports, { width: 425, height: 823 }]) {
      await page.setViewportSize(viewport)
      await expectPageFits(page, 'outstanding balances')
      await expectInsideViewport(views)
      for (const card of await cards.all()) {
        const overflowing = await card.evaluate(element => Array.from(element.querySelectorAll('header, dl, p, .payment-actions, a'))
          .some(node => node.scrollWidth - node.clientWidth > 1))
        expect(overflowing).toBe(false)
        for (const action of await card.getByRole('link').all()) expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      }
      if ([375, 768, 1440].includes(viewport.width)) {
        await page.screenshot({ path: info.outputPath(`outstanding-balances-${viewport.width}.png`), animations: 'disabled' })
      }
    }

    if (await cards.count()) {
      const card = cards.first()
      const details = card.getByRole('link', { name: 'View Payment Details' })
      const detailsUrl = (await details.getAttribute('href'))!
      await details.click()
      await expect(page).toHaveURL(url => url.pathname + url.search === detailsUrl)
      if (detailsUrl.includes('payment=')) {
        await expect(page.getByRole('dialog', { name: 'Payment details' })).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(balances).toHaveAttribute('aria-current', 'page')
      } else {
        await expect(transactions).toHaveAttribute('aria-current', 'page')
        await balances.click()
        await expect(balances).toHaveAttribute('aria-current', 'page')
      }
    }
    await transactions.click()
    await expect(transactions).toHaveAttribute('aria-current', 'page')
    await expect(page).toHaveURL(/\/customer\/payments$/)
  })
})

test('customer navigation switches cleanly at the phone and laptop boundaries', async ({ page }) => {
  await page.setViewportSize({ width: 767, height: 1024 })
  await page.goto('/customer')
  for (const width of [767, 768, 820, 1023, 1024, 1140, 1279, 1280, 1366, 1440, 1920, 768]) {
    await page.setViewportSize({ width, height: 768 })
    const sidebar = page.locator('.customer-sidebar')
    const bottom = page.locator('.customer-bottom-nav')
    if (width < sidebarMin) {
      await expect(sidebar).toBeHidden()
      await expectInsideViewport(bottom)
      await expect(bottom.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
      expect(await page.locator('.customer-workspace').evaluate(element => element.getBoundingClientRect().left)).toBeLessThanOrEqual(24)
    } else {
      await expect(bottom).toBeHidden()
      await expect(sidebar).toBeVisible()
      await expect(sidebar.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
      await expect(sidebar.getByRole('button', { name: width < 1280 ? 'Expand sidebar' : 'Collapse sidebar' })).toBeVisible()
    }
    await expectPageFits(page, `Customer navigation at ${width}px`)
  }
})

test('laptop and desktop sidebar choices work by keyboard and persist independently', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.goto('/customer')
  const sidebar = page.locator('.customer-sidebar')
  const collapse = page.getByRole('button', { name: 'Collapse sidebar' })
  const expand = page.getByRole('button', { name: 'Expand sidebar' })
  await expect(sidebar).toHaveCSS('width', '76px')
  await expect(expand).toHaveAttribute('aria-expanded', 'false')
  await sidebar.getByRole('link', { name: 'Facilities' }).focus()
  await expect(page.getByRole('tooltip')).toHaveText('Facilities')

  await expand.press('Enter')
  await expect(collapse).toBeFocused()
  await expect(collapse).toHaveAttribute('aria-expanded', 'true')
  await expectPageFits(page, 'expanded 1024px sidebar')
  await expect(page.locator('.customer-reservations .customer-mobile-records')).toBeVisible()
  await page.reload()
  await expect(collapse).toHaveAttribute('aria-expanded', 'true')

  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(collapse).toHaveAttribute('aria-expanded', 'true')
  await collapse.press('Enter')
  await expect(expand).toBeFocused()
  await expect(sidebar).toHaveCSS('width', '76px')
  await expectPageFits(page, 'desktop navigation')
  await page.setViewportSize({ width: 1140, height: 800 })
  await expect(collapse).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('.customer-reservations .customer-table')).toBeVisible()
  await expectPageFits(page, 'expanded 1140px sidebar')
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(expand).toHaveAttribute('aria-expanded', 'false')
  await expand.press('Enter')
  await expect(collapse).toBeFocused()
})
