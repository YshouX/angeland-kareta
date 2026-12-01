import { expect, test } from '@playwright/test'
import { dateOffset, manilaDate } from '../../src/lib/admin/report-filters'
import { expectInsideViewport, expectPageFits } from './viewport'

const adminState = process.env.RESPONSIVE_ADMIN_STATE

test('Dashboard recent reservations link to matching Bookings and scoped details', async ({ browser }) => {
  test.skip(!adminState || process.env.RESPONSIVE_DASHBOARD_LINKS !== '1', 'Use the isolated Dashboard reservation fixture.')
  const context = await browser.newContext({ storageState: adminState })
  try {
    const page = await context.newPage()
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
    const today = manilaDate()
    const start = dateOffset(today, 25)
    const end = dateOffset(today, 40)
    const dashboard = '/admin?range=custom&start=' + start + '&end=' + end
    const recent = page.getByRole('region', { name: 'Recent Reservations', exact: true })
    const details = page.getByRole('dialog', { name: 'Reservation details' })
    const rows = page.getByRole('table', { name: 'Reservation bookings' })
    const references = ['ROW-ACTION-PENDING', 'ROW-ACTION-CONFIRMED', 'DASHBOARD-WALKIN-PENDING', 'DASHBOARD-WALKIN-CANCELLED']
    for (const viewport of [{ width: 1440, height: 900 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport)
      await page.goto(dashboard)
      await expect(recent.getByRole('link', { name: 'View All Reservations' })).toBeVisible()
      await expectPageFits(page, 'Dashboard recent reservations')
      await recent.getByRole('link', { name: 'View All Reservations' }).click()
      await expect(page).toHaveURL(/\/admin\/reservations\?status=all/)
      await expect(page.getByRole('link', { name: 'Bookings', exact: true })).toHaveAttribute('aria-current', 'page')
      await expect(page.getByRole('button', { name: 'All reservations' })).toHaveAttribute('aria-pressed', 'true')
      for (const reference of references) await expect(rows.getByRole('row', { name: new RegExp(reference) })).toBeVisible()
      await expect(rows).not.toContainText('DASHBOARD-OUTSIDE')

      const reference = viewport.width >= 1280 ? references[0] : viewport.width >= 768 ? references[1] : references[3]
      await page.goto(dashboard)
      await recent.getByRole('link', { name: 'View details for ' + reference }).click()
      await expect(details.getByRole('heading', { name: reference })).toBeVisible()
      await expectInsideViewport(details)
      await expect(details).toContainText('Fixture Visitor')
      await expect(details).toContainText(/Visit schedule/)
      await expect(details).toContainText('Payment summary')
      if (reference === references[3]) {
        await expect(details).toContainText('Walk-in reservation')
        await expect(details).toContainText('Cancelled')
        await expect(details.getByRole('button', { name: 'Confirm Reservation' })).toHaveCount(0)
      } else if (reference === references[0]) {
        await expect(details.getByRole('button', { name: 'Reject Reservation' })).toBeVisible()
      }
      await details.getByRole('button', { name: 'Close' }).click()
      await expect(details).toBeHidden()
      await expect(rows.getByRole('row', { name: new RegExp(reference) })).toBeVisible()
    }

    for (const facility of ['facility:2', 'category:rooms']) {
      await page.goto(dashboard + '&status=pending&facility=' + encodeURIComponent(facility))
      await recent.getByRole('link', { name: 'View All Reservations' }).click()
      await expect(rows).toContainText('DASHBOARD-WALKIN-PENDING')
      await expect(rows).not.toContainText('DASHBOARD-WALKIN-CANCELLED')
      await expect(rows).not.toContainText('ROW-ACTION-CONFIRMED')
      if (facility === 'facility:2') await expect(rows).not.toContainText('ROW-ACTION-PENDING')
      else await expect(rows).toContainText('ROW-ACTION-PENDING')
      const url = new URL(page.url())
      expect(url.searchParams.get('facility')).toBe(facility)
      expect(url.searchParams.get('reportStatus')).toBe('pending')
      expect(url.searchParams.get('start')).toBe(start)
      expect(url.searchParams.get('end')).toBe(end)
      await page.getByRole('button', { name: 'Return to booking queue' }).click()
      await expect(page.getByRole('button', { name: 'Awaiting approval' })).toHaveAttribute('aria-pressed', 'true')
      await expect(rows).toContainText('ROW-ACTION-PENDING')
    }

    await page.goto(dashboard + '&status=pending&facility=facility%3A2')
    await recent.getByRole('link', { name: 'View details for DASHBOARD-WALKIN-PENDING' }).click()
    await expect(details.getByRole('heading', { name: 'DASHBOARD-WALKIN-PENDING' })).toBeVisible()
    await expect(details).toContainText('Walk-in reservation')
    await expect(details.getByText('Pending', { exact: true })).toBeVisible()
    await expect(details.getByRole('button', { name: 'Confirm Reservation' })).toHaveCount(0)

    await page.goto('/admin?basis=booking&status=cancelled')
    await recent.getByRole('link', { name: 'View All Reservations' }).click()
    await expect(rows).toContainText('DASHBOARD-WALKIN-CANCELLED')
    await expect(rows).not.toContainText('ROW-ACTION-PENDING')
    expect(new URL(page.url()).searchParams.get('basis')).toBe('booking')
    await page.goto(page.url() + '&details=9223372036854775807')
    await expect(details.getByRole('status')).toContainText('This reservation could not be found.')
    expect(errors).toEqual([])
  } finally {
    await context.close()
  }
})
