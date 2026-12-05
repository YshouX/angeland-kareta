import { expect, test } from '@playwright/test'
import { expectInsideViewport, expectPageFits, viewports } from './viewport'

test('only sign-in HTML denies framing, including after redirects', async ({ request }) => {
  for (const path of ['/sign-in', '/sign-in/?error=GoogleUnavailable', '/api/auth/signin']) {
    const response = await request.get(path)
    expect(response.status()).toBe(200)
    expect(new URL(response.url()).pathname).toBe('/sign-in')
    const headers = response.headers()
    expect(headers['content-type']).toContain('text/html')
    expect(headers['content-security-policy']).toBe("frame-ancestors 'none'")
    expect(headers['x-frame-options']).toBe('DENY')
  }

  for (const path of ['/', '/sign-up', '/forgot-password']) {
    const response = await request.get(path)
    expect(response.status()).toBe(200)
    const headers = response.headers()
    expect(headers['content-security-policy'] ?? '').not.toMatch(/frame-ancestors/)
    expect(headers['x-frame-options']).toBeUndefined()
  }
})

for (const viewport of viewports) {
  test.describe(`${viewport.width}px`, () => {
    test.use({ viewport, isMobile: viewport.width < 768, hasTouch: viewport.width < 1280 })

    test('public and authentication pages fit', async ({ page }) => {
      const routes = [
        ['/', 'Kareta Falls'],
        ['/sign-in', 'Welcome back'],
        ['/sign-up', 'Create a Customer Account'],
        ['/forgot-password', 'Forgot your password'],
      ]
      for (const [path, heading] of routes) {
        await page.goto(path)
        await expect(page.getByRole('heading', { name: new RegExp(heading, 'i') }).first()).toBeVisible()
        await expectPageFits(page, path)
      }
    })

    test('public rental rates expand and fit', async ({ page }, info) => {
      await page.goto('/')
      const grounds = page.locator('#explore')
      const water = grounds.locator('summary').filter({ hasText: 'Water Activity Rentals' })
      const cooking = grounds.locator('summary').filter({ hasText: 'Cooking Equipment & Utensil Rentals' })
      const waterRates = grounds.getByRole('table', { name: 'Water activity rental rates' })
      const cookingRates = grounds.getByRole('table', { name: 'Cooking equipment and utensil rental rates' })

      await expect(waterRates).toBeHidden()
      await expect(cookingRates).toBeHidden()
      if (viewport.width < 1280) {
        await water.tap()
        await cooking.tap()
      } else {
        await water.click()
        await cooking.click()
      }

      await expect(waterRates.getByRole('row')).toHaveCount(8)
      await expect(waterRates.getByRole('cell', { name: 'Free', exact: true })).toHaveCount(2)
      await expect(waterRates.getByRole('row', { name: /^Kayak Boat/ })).toContainText('₱100/hour')
      await expect(cookingRates.getByRole('row')).toHaveCount(8)
      await expect(cookingRates.getByRole('row', { name: /^Complete Utensil Set/ })).toContainText('₱500/set')
      await expect(grounds.getByRole('heading', { name: 'Life Vest Policy' })).toBeVisible()
      await expect(grounds.getByRole('heading', { name: 'Kitchen Safety Policy' })).toBeVisible()
      const inclusions = grounds.getByRole('heading', { name: 'Complete Utensil Set Inclusions' }).locator('+ ul')
      await expect(inclusions.getByRole('listitem')).toHaveCount(12)

      const waterBox = (await water.boundingBox())!
      const cookingBox = (await cooking.boundingBox())!
      expect(Math.min(waterBox.height, cookingBox.height)).toBeGreaterThanOrEqual(44)
      if (viewport.width < 1280) {
        expect(cookingBox.x).toBeCloseTo(waterBox.x)
        expect(cookingBox.y).toBeGreaterThan(waterBox.y)
      } else {
        expect(cookingBox.x).toBeGreaterThan(waterBox.x + waterBox.width)
        expect(cookingBox.y).toBeCloseTo(waterBox.y)
      }
      await expectPageFits(page, 'expanded public rental rates')

      if ([320, 820, 1440].includes(viewport.width)) {
        await water.locator('../..').screenshot({ path: info.outputPath('public-rentals.png') })
      }
      for (const [summary, rates] of [[water, waterRates], [cooking, cookingRates]]) {
        await summary.press('Space')
        await expect(rates).toBeHidden()
        await summary.press('Enter')
        await expect(rates).toBeVisible()
      }
    })
  })
}

test('short phone landscape menu stays reachable', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 390 })
  await page.goto('/')
  const menu = page.getByRole('button', { name: /menu/i })
  await menu.focus()
  await menu.press('Enter')
  const signIn = page.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('link', { name: 'Sign In' })
  await expect(signIn).toBeVisible()
  await signIn.press('Enter')
  await expect(page).toHaveURL(/\/sign-in$/)
  await expectPageFits(page, 'landscape sign-in')
})

test('landing sections, costs, policies, and area maps stay usable at the requested widths', async ({ page }, info) => {
  test.setTimeout(60_000)
  const widths = [320, 375, 425, 768, 1024, 1440, 1920, 2560]
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const sections = ['#facilities', '#entrance-fees', '#explore', '#grounds-title', '#getting-here',
    '#shuttle-fares', '#other-costs-title', '#resort-map', '#how-to-book', '#policies', 'main + footer']
  expect(await page.evaluate(selectors => selectors.every((selector, index) => {
    const previous = index > 0 ? document.querySelector(selectors[index - 1]) : null
    const current = document.querySelector(selector)
    return current && (!previous || !!(previous.compareDocumentPosition(current) & Node.DOCUMENT_POSITION_FOLLOWING))
  }), sections)).toBe(true)

  const categories = page.getByRole('tablist', { name: 'Facility categories' })
  const areas = page.getByRole('tablist', { name: 'Resort map areas' })
  const locations = page.locator('#getting-here')
  await expect(locations.getByRole('link', { name: 'Get Directions' })).toHaveAttribute('href', /^https:\/\/www\.google\.com\/maps\/dir\//)
  await expect(locations.getByRole('link', { name: 'Open in Google Maps' })).toHaveAttribute('href', /^https:\/\/www\.google\.com\/maps\/search\//)
  await expect(locations.locator('iframe')).toHaveAttribute('src', /output=embed/)
  await locations.getByText('View Shuttle Fares', { exact: true }).click()
  await expect(page.getByRole('table', { name: 'Shuttle fares' })).toContainText('₱700 per trip')
  for (const label of ['Parking Rules', 'Guide Extensions', 'Reservations & Rebooking', 'Pet Policy']) {
    await page.locator('summary').filter({ hasText: label }).click()
  }

  for (const viewport of [{ width: 425, height: 820 }, ...viewports].filter(item => widths.includes(item.width))) {
    await page.setViewportSize(viewport)
    await expectPageFits(page, 'landing at ' + viewport.width)
    await expect(page.locator('main > #resort-map + #how-to-book + #policies:last-child')).toBeVisible()
    if (viewport.width < 640) {
      await expect.poll(() => categories.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true)
    }
    const hero = page.getByRole('heading', { level: 1 }).locator('xpath=ancestor::section')
    const image = hero.getByRole('img').first()
    await expect(image).toHaveCSS('object-fit', 'cover')
    await expect(image).toHaveAttribute('fetchpriority', 'high')
    await expect(image).toHaveAttribute('srcset', /\/_next\/image\?/)
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0)
    if ([375, 768, 1440].includes(viewport.width)) {
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.screenshot({ path: info.outputPath('landing-' + viewport.width + '.png'), fullPage: true })
    }
  }
  await page.setViewportSize({ width: 320, height: 568 })
  await categories.getByRole('tab', { name: 'Rooms & Huts' }).press('End')
  const events = categories.getByRole('tab', { name: 'Pavilions & Events' })
  await expect(events).toBeFocused()
  await expect(events).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => categories.evaluate(element => element.scrollLeft)).toBeGreaterThan(0)
  await events.press('Home')
  await expect(categories.getByRole('tab', { name: 'Rooms & Huts' })).toBeFocused()

  await areas.getByRole('tab', { name: 'Pook Balete' }).press('ArrowRight')
  await expect(areas.getByRole('tab', { name: 'Pook Siklab' })).toBeFocused()
  await expect(page.getByRole('tabpanel', { name: 'Pook Siklab' }).getByRole('img')).toHaveCSS('object-fit', 'contain')
  const fullMap = page.getByRole('button', { name: 'View Full Map' })
  await fullMap.click()
  const mapDialog = page.getByRole('dialog', { name: 'Pook Siklab' })
  await expectInsideViewport(mapDialog)
  await mapDialog.getByRole('button', { name: 'Zoom in' }).click()
  await expect(mapDialog.getByText('125%')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(fullMap).toBeFocused()
  await expectPageFits(page, 'landing after closing the full map')

  const costNavigation = page.getByRole('navigation', { name: 'Full visit cost tables' })
  for (const [label, hash] of [['Entrance Fees', 'entrance-fees'], ['Parking Rates', 'parking-rates'], ['Tour Guide Rates', 'tour-guide-rates']]) {
    await costNavigation.getByRole('link', { name: label }).click()
    await expect(page).toHaveURL(new RegExp('#' + hash + '$'))
  }
  const footerNavigation = page.getByRole('navigation', { name: 'Plan your visit' })
  for (const [label, hash] of [['Facilities & Rates', 'facilities'], ['Getting Here', 'getting-here'], ['Resort Map', 'resort-map'], ['Park Policies', 'policies']]) {
    await footerNavigation.getByRole('link', { name: label }).click()
    await expect(page).toHaveURL(new RegExp('#' + hash + '$'))
    await expect(page.locator('#' + hash)).toHaveCount(1)
  }
  await expect(page.locator('#how-to-book')).toHaveCount(1)
  await page.locator('#how-to-book').getByRole('link', { name: 'Book a Visit' }).click()
  await expect(page).toHaveURL(/\/sign-in$/)
  expect(errors).toEqual([])
})

test('sign-in carousel has usable phone touch targets', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/sign-in')
  const controls = page.getByRole('group', { name: 'Choose a resort photo' }).getByRole('button')
  await expect(controls).toHaveCount(3)
  for (const button of await controls.all()) {
    const bounds = (await button.boundingBox())!
    expect(bounds.width).toBeGreaterThanOrEqual(44)
    expect(bounds.height).toBeGreaterThanOrEqual(44)
  }
  await controls.nth(1).press('Enter')
  await expect(controls.nth(1)).toHaveAttribute('aria-current', 'true')
})
