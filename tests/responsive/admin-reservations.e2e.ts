import { expect, test, type Page, type Route } from '@playwright/test'
import { dateLabel, manilaDate } from '../../src/lib/admin/report-filters'
import { expectInsideViewport, expectPageFits, viewports } from './viewport'

const adminState = process.env.RESPONSIVE_ADMIN_STATE

const calendarDate = () => {
  const today = manilaDate()
  return today.slice(0, 8) + (today.endsWith('-01') ? '02' : '01')
}

async function applyCalendarDate(page: Page, date: string) {
  await page.getByLabel('Calendar date').click()
  const picker = page.getByRole('dialog', { name: 'Select date range' })
  await picker.getByRole('button', { name: dateLabel(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) }).click()
  await picker.getByRole('button', { name: 'Apply date range' }).click()
}

async function expectFullWidth(page: Page) {
  await expect.poll(() => page.evaluate(() => {
    const header = document.querySelector('.admin-header')!
    const nav = document.querySelector('#admin-main nav')!
    const panel = document.querySelector('#admin-main .admin-card')!
    const right = header.getBoundingClientRect().right
    return Math.max(...[nav, panel].map(element => Math.abs(element.getBoundingClientRect().right - right)))
  })).toBeLessThanOrEqual(1)
}

test('Admin reservation tabs retain the shell and fit the standard widths', async ({ browser }) => {
  test.skip(!adminState, 'Use an Administrator session from an isolated database.')
  test.setTimeout(120_000)
  const context = await browser.newContext({ storageState: adminState, reducedMotion: 'reduce' })
  try {
    const page = await context.newPage()
    await page.goto('/admin/reservations')
    const navigation = page.getByRole('navigation', { name: 'Reservation sections' })
    const started = await page.evaluate(() => performance.timeOrigin)
    const tabs = [
      { label: 'Bookings', heading: 'Booking records' },
      { label: 'Requests', heading: 'Requests' },
      { label: 'Availability', heading: 'Facility schedule' },
    ]
    for (const viewport of viewports) {
      await page.setViewportSize(viewport)
      for (const { label, heading } of tabs) {
        const tab = navigation.getByRole('link', { name: label })
        await tab.click()
        await expect(page.getByRole('heading', { level: 1, name: 'Reservations', exact: true })).toBeVisible()
        await expect(page.getByRole('heading', { level: 2, name: heading, exact: true })).toBeVisible()
        await expect(tab).toHaveAttribute('aria-current', 'page')
        await expectInsideViewport(tab)
        await expectPageFits(page, `${label} at ${viewport.width}px`)
        await expectFullWidth(page)
      }
    }
    const date = calendarDate()
    await applyCalendarDate(page, date)
    await expect(page).toHaveURL(new RegExp(`from=${date}&to=${date}$`))
    await expect(page.getByLabel('Calendar date')).toContainText(dateLabel(date))

    await navigation.getByRole('link', { name: 'Bookings' }).click()
    await page.getByLabel('Reservation reference').fill('NO-MATCH-RESERVATIONS')
    await expect(page).toHaveURL(/q=NO-MATCH-RESERVATIONS$/)
    await expect(page.getByRole('heading', { name: 'No bookings in this view' })).toBeVisible()
    await page.getByRole('button', { name: 'View booking history' }).click()
    await expect(page.getByRole('button', { name: 'Booking history', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByLabel('Reservation reference')).toHaveValue('NO-MATCH-RESERVATIONS')

    await navigation.getByRole('link', { name: 'Requests' }).click()
    await page.getByLabel('Search requests').fill('no match reservations')
    await page.getByRole('button', { name: 'Approved', exact: true }).click()
    await page.getByRole('button', { name: 'Extension', exact: true }).click()
    await expect(page).toHaveURL(/q=no\+match\+reservations&status=approved&type=extension$/)
    await expect(page.getByRole('button', { name: 'Extension', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'Clear All' }).click()
    await expect(page.getByLabel('Search requests')).toHaveValue('')
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(started)

    await page.setViewportSize({ width: 1920, height: 1080 })
    const workspace = page.locator('.admin-workspace')
    const expanded = await workspace.boundingBox()
    await page.getByRole('button', { name: 'Collapse sidebar' }).click()
    await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible()
    await expect.poll(async () => (await workspace.boundingBox())!.width).toBeGreaterThan(expanded!.width)
    await expectFullWidth(page)
    await page.getByRole('button', { name: 'Expand sidebar' }).click()
    await expect.poll(async () => (await workspace.boundingBox())!.width).toBeCloseTo(expanded!.width)
    await expectFullWidth(page)
  } finally {
    await context.close()
  }
})

test('Reservation updates replace pending results with skeletons while controls remain usable', async ({ browser }) => {
  test.skip(!adminState, 'Use an Administrator session from an isolated database.')
  const context = await browser.newContext({ storageState: adminState, reducedMotion: 'reduce' })
  try {
    const page = await context.newPage()
    await page.goto('/admin/reservations')
    const navigation = page.getByRole('navigation', { name: 'Reservation sections' })

    async function checkPending(view: string, path: string, key: string, value: string, change: () => Promise<void>, label: string) {
      let release!: () => void
      const gate = new Promise<void>(resolve => { release = resolve })
      const matches = (url: URL) => url.pathname === path && url.searchParams.get(key) === value
      const hold = async (route: Route) => { await gate; await route.continue() }
      await page.route(matches, hold)
      try {
        await change()
        const skeleton = page.locator(`[data-reservation-skeleton="${view}"]`)
        await expect(skeleton).toBeVisible()
        await expect(navigation.getByRole('link', { name: 'Bookings' })).toBeEnabled()
        await expect(page.getByLabel(label)).toBeEnabled()
        await expect(page.getByRole('heading', { name: /^No (bookings|requests|facilities)/ })).toHaveCount(0)
        await expect(skeleton.locator('[data-slot="skeleton"]:visible').first()).toHaveCSS('animation-name', 'none')
      } finally {
        release()
      }
      await expect(page).toHaveURL(url => matches(url))
      await expect(page.locator(`[data-reservation-skeleton="${view}"]`)).toHaveCount(0)
      await page.unroute(matches, hold)
    }

    const reference = page.getByLabel('Reservation reference')
    await checkPending('bookings', '/admin/reservations', 'q', 'WAITING-SKELETON', () => reference.fill('WAITING-SKELETON'), 'Reservation reference')
    await navigation.getByRole('link', { name: 'Requests' }).click()
    const search = page.getByLabel('Search requests')
    await checkPending('requests', '/admin/reservation-requests', 'q', 'waiting skeleton', () => search.fill('waiting skeleton'), 'Search requests')
    await navigation.getByRole('link', { name: 'Availability' }).click()
    const date = calendarDate()
    await checkPending('availability', '/admin/availability', 'from', date, () => applyCalendarDate(page, date), 'Calendar date')
  } finally {
    await context.close()
  }
})
