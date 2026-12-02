import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { expectInsideViewport, expectPageFits, viewports } from './viewport'
import { rangeLabel } from '../../src/lib/admin/report-filters'

const adminState = process.env.RESPONSIVE_ADMIN_STATE
const fixtures = process.env.RESPONSIVE_ANALYTICS_FIXTURES === '1'
const query = 'range=custom&start=2026-11-01&end=2026-11-07'
const base = '/admin/analytics?' + query
const metric = (page: Page, title: string) => page.locator('section:not([aria-label])').filter({ has: page.getByRole('heading', { name: title, exact: true }) })
test.use({ storageState: adminState, acceptDownloads: true })

test('report ranges and charts hydrate with different browser date separators', async ({ page }) => {
  test.skip(!adminState || !fixtures, 'Use disposable analytics fixtures and Administrator credentials.')
  const range = { preset: 'custom', start: '2026-10-26', end: '2026-11-24' } as const
  const expected = rangeLabel(range)
  const separator = expected.includes('\u2009') ? ' – ' : '\u2009–\u2009'
  const errors: string[] = []
  const recordError = (message: string) => {
    if (/hydration|Minified React error #418/i.test(message)) errors.push(message)
  }
  page.on('pageerror', error => recordError(new URL(page.url()).pathname + ' ' + error.message))
  page.on('console', message => {
    if (message.type() === 'error') recordError(new URL(page.url()).pathname + ' ' + message.text())
  })
  await page.addInitScript(nextSeparator => {
    const format = Intl.DateTimeFormat.prototype.formatRange
    Intl.DateTimeFormat.prototype.formatRange = function(...args) {
      return format.apply(this, args).replace(/\s*–\s*/, nextSeparator)
    }
  }, separator)
  const rangeQuery = `range=${range.preset}&start=${range.start}&end=${range.end}`

  await page.goto('/admin/analytics?tab=reports&' + rangeQuery)
  await page.getByRole('button', { name: 'Custom Range' }).click()
  const dialog = page.getByRole('dialog', { name: 'Custom date range' })
  await expect(dialog).toBeVisible()
  const label = page.locator('section[aria-label="Analytics filters"] p').first()
  expect(await label.textContent()).toBe(expected + ' · Philippine time')
  const changed = { ...range, start: '2025-12-29', end: '2026-01-03' }
  await dialog.getByLabel('Start date').fill(changed.start)
  await dialog.getByLabel('End date').fill(changed.end)
  await dialog.getByRole('button', { name: 'Apply range' }).click()
  await expect.poll(() => label.textContent()).toBe(rangeLabel(changed) + ' · Philippine time')

  await page.goto('/admin?' + rangeQuery)
  await page.getByRole('button', { name: 'Filters', exact: true }).click()
  const filters = page.getByRole('dialog', { name: 'Filters' })
  await expect(filters).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(filters).toBeHidden()
  expect(await page.getByRole('region', { name: 'Reporting overview' }).locator('p').first().textContent()).toContain(expected)

  await page.goto(base)
  await page.getByRole('button', { name: 'Custom Range' }).click()
  await expect(dialog).toBeVisible()
  expect(await page.locator('svg title').first().textContent()).toContain('1 Nov')
  expect(errors).toEqual([])
})

for (const viewport of viewports) {
  test.describe(`${viewport.width}px`, () => {
    test.use({ viewport, isMobile: viewport.width < 768, hasTouch: viewport.width < 1280 })
    test('analytics charts, filters, and report previews fit the workspace', async ({ page }, info) => {
      test.skip(!adminState || !fixtures, 'Use disposable analytics fixtures and Administrator credentials.')
      await page.goto(base)
      await expect(metric(page, 'Total reservations')).toContainText('6')
      await expect(metric(page, 'Tourist arrivals')).toContainText('9 Pax')
      await expect(metric(page, 'Verified revenue')).toContainText('₱850.00')
      await expect(metric(page, 'Facility utilization')).toContainText('21.4%')
      await expectPageFits(page, 'Overview')
      const timeOrigin = await page.evaluate(() => performance.timeOrigin)
      const plot = page.getByRole('region', { name: 'Reservation trend' }).getByRole('group')
      if (viewport.width < 768) await plot.locator('svg').tap({ position: { x: 75, y: 50 } })
      else {
        await plot.focus()
        await plot.press('Home')
        await expect(page.getByRole('region', { name: 'Reservation trend' }).getByText('1 Nov · Reservations', { exact: true })).toBeVisible()
      }
      if (viewport.width === 1920) {
        const card = page.getByRole('region', { name: 'Reservation trend' })
        const expanded = (await card.boundingBox())!.width
        await page.getByRole('button', { name: 'Collapse sidebar' }).click()
        await expect.poll(async () => (await card.boundingBox())!.width).toBeGreaterThan(expanded)
        await expectPageFits(page, 'Overview with collapsed sidebar')
        await page.getByRole('button', { name: 'Expand sidebar' }).click()
        await expect.poll(async () => Math.round((await card.boundingBox())!.width)).toBe(Math.round(expanded))
      }
      if ([390, 820, 1920].includes(viewport.width)) await page.screenshot({ path: info.outputPath('overview.png'), fullPage: true })
      await page.getByRole('link', { name: 'Tourist Analytics', exact: true }).click()
      await expect(metric(page, 'Unique customers')).toContainText('2')
      await expect(metric(page, 'Returning customers')).toContainText('1')
      await expect(metric(page, 'Most common origin')).toContainText('Fixture City B')
      await expect(page.getByRole('region', { name: 'Tourism seasonality' }).getByRole('group')).toBeVisible()
      await expectPageFits(page, 'Tourist Analytics')
      const dateButton = page.getByRole('button', { name: 'Custom Range' })
      await dateButton.click()
      await expectInsideViewport(page.getByRole('dialog', { name: 'Custom date range' }))
      await page.keyboard.press('Escape')
      if (viewport.width === 1920) await page.screenshot({ path: info.outputPath('tourist-analytics.png'), fullPage: true })
      await page.getByRole('link', { name: 'Reports', exact: true }).click()
      await expect(page.getByRole('heading', { name: 'Reservation Report', exact: true })).toBeVisible()
      await expectPageFits(page, 'Reports')
      expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin)
    })
  })
}

test('filters and exports reuse the same reservation, revenue, tourist and facility totals', async ({ page, browserName }, info) => {
  test.skip(!adminState || !fixtures || browserName !== 'chromium', 'Use disposable analytics fixtures in Chromium.')
  await page.goto(base)
  const revenueTrend = page.getByRole('region', { name: 'Revenue trend' })
  await expect(async () => {
    await revenueTrend.getByLabel('Currency').selectOption('USD')
    await expect(revenueTrend.getByText('USD 12.00', { exact: true })).toBeVisible({ timeout: 500 })
  }).toPass({ timeout: 8000 })
  const tour = page.getByRole('button', { name: 'Overnight', exact: true })
  await tour.click()
  await expect(tour).toHaveAttribute('aria-pressed', 'true')
  await expect(metric(page, 'Tourist arrivals')).toContainText('3 Pax')
  await page.getByRole('button', { name: 'Walk-in', exact: true }).click()
  await expect(page).toHaveURL(/visit=overnight&channel=walk_in/)
  await expect(metric(page, 'Verified revenue')).toContainText('₱149.75')
  await page.getByRole('button', { name: 'Clear All' }).click()
  await expect(metric(page, 'Tourist arrivals')).toContainText('9 Pax')
  await page.getByLabel('Facility category').selectOption('rooms')
  await expect(metric(page, 'Tourist arrivals')).toContainText('6 Pax')
  await page.getByRole('button', { name: 'Clear All' }).click()
  await page.getByRole('button', { name: 'Custom Range' }).click()
  await page.getByLabel('Start date').fill('2026-11-08')
  await page.getByRole('button', { name: 'Apply range' }).click()
  await expect(page.getByRole('alert')).toContainText('Start date must be on or before end date.')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByRole('link', { name: 'Reports', exact: true }).click()

  const header = page.getByRole('article', { name: 'Report preview' })
  await expect(header.getByRole('row').filter({ hasText: 'Total reservations' })).toContainText('6')
  async function exportCsv() {
    const download = page.waitForEvent('download')
    await header.getByRole('button', { name: 'Download CSV' }).click()
    return readFile((await (await download).path())!, 'utf8')
  }
  await expect(header).toContainText('Applied filters')
  const reservations = await exportCsv()
  expect(reservations).toContain('"Total reservations","6"')
  expect(reservations).toContain('"Filters","All visits, facility categories, and channels"')
  await page.getByLabel('Report type').selectOption('revenue')
  await expect(header.getByRole('heading', { name: 'Revenue Report' })).toBeVisible()
  await expect(header.getByRole('region', { name: 'Verified collections by currency' })).toContainText('₱850.00')
  await expect(header.getByRole('region', { name: 'Verified collections by currency' })).toContainText('USD 12.00')
  expect(await exportCsv()).toContain('"PHP","850.00","3"')
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('navigation', { name: 'Analytics sections' })).toBeHidden()
  await expect(header.getByRole('heading', { name: 'Revenue Report' })).toBeVisible()
  const pdfPath = info.outputPath('revenue-report.pdf')
  const pdf = await page.pdf({ path: pdfPath, format: 'A4', printBackground: true })
  expect(pdf.subarray(0, 4).toString()).toBe('%PDF')
  await page.emulateMedia({ media: 'screen' })
  await page.getByLabel('Report type').selectOption('tourists')
  await expect(header.getByRole('heading', { name: 'Tourist Analytics Report' })).toBeVisible()
  const origins = header.getByRole('region', { name: 'Customer origins' })
  await expect(origins).toContainText('Fixture City B')
  await expect(origins.getByRole('row').filter({ hasText: 'Fixture City B' })).toContainText('2')
  expect(await exportCsv()).toContain('"Unique customers","2"')
  await page.getByLabel('Report type').selectOption('facilities')
  await expect(header.getByRole('heading', { name: 'Facility Utilization Report' })).toBeVisible()
  await expect(header.getByRole('row').filter({ hasText: 'Weighted utilization' })).toContainText('21.4%')
  const facilities = await exportCsv()
  expect(facilities).toContain('"Eligible facilities","3"')
  expect(facilities).toContain('"Booked hours","66.00"')

  await page.goto('/admin/analytics?tab=tourists&range=custom&start=2026-08-01&end=2026-11-07')
  await expect(metric(page, 'Tourist arrivals')).toContainText('11 Pax')
  await expect(metric(page, 'Returning customers')).toContainText('0')
  await expect(page.getByRole('region', { name: 'Tourism seasonality' }).getByRole('group')).toBeVisible()
  await page.goto('/admin/analytics?tab=tourists&range=custom&start=2025-01-01&end=2025-01-07')
  await expect(metric(page, 'Tourist arrivals')).toContainText('0 Pax')
  await expect(page.getByRole('heading', { name: 'No arrivals recorded' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Customer origins' })).toContainText('No matching data')
})
