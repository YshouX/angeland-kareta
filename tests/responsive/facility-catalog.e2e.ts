import { expect, test } from '@playwright/test'
import { expectPageFits, viewports } from './viewport'

const customerState = process.env.RESPONSIVE_CUSTOMER_STATE
const catalog = '/customer/facilities'
const categories = [
  ['Rooms & Huts', 'rooms', 'Amihan Teepee Room'],
  ['Day Tour Cottages', 'cottages', 'Small Umbrella Cottage'],
  ['Camping', 'camping', 'Camping Tent'],
  ['Pavilions & Events', 'events', 'Pavilions 1 & 2'],
] as const

test.skip(!customerState, 'Set RESPONSIVE_CUSTOMER_STATE for an isolated Customer session with the resort inventory.')
test.use({ storageState: customerState, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

test('categories are the only catalog controls and switch by keyboard and touch', async ({ page }) => {
  await page.goto(catalog + '?visit=overnight&pax=99&q=obsolete')
  const tabs = page.getByRole('tablist', { name: 'Facility category' })
  await expect(tabs.getByRole('tab')).toHaveText(categories.map(([label]) => label))
  await expect(page.getByRole('combobox')).toHaveCount(0)
  await expect(page.getByPlaceholder('Any Pax')).toHaveCount(0)
  await expect(page.getByLabel('Search by facility name')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Search facilities' })).toHaveCount(0)
  const panel = page.getByRole('tabpanel')
  await expect(panel.getByRole('heading', { name: categories[0][2], exact: true })).toBeVisible()

  const started = await page.evaluate(() => performance.timeOrigin)
  await tabs.getByRole('tab', { name: categories[0][0] }).press('ArrowRight')
  for (const [index, [label, category, facility]] of categories.slice(1).entries()) {
    const tab = tabs.getByRole('tab', { name: label })
    if (index > 0) await tab.tap()
    await expect(tab).toHaveAttribute('aria-selected', 'true')
    await expect(panel.getByRole('heading', { name: facility, exact: true })).toBeVisible()
    await expect(page).toHaveURL(catalog + '?category=' + category)
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(started)
  }

  const details = panel.getByRole('link', { name: 'View Details for Pavilions 1 & 2' })
  await expect(details).toHaveAttribute('href', /^\/customer\/facilities\/\d+$/)
  await details.click()
  await expect(page.getByRole('heading', { name: 'Pavilions 1 & 2', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Back to Facilities' }).click()
  await expect(tabs.getByRole('tab', { name: 'Pavilions & Events' })).toHaveAttribute('aria-selected', 'true')
})

test('the category row supports native swipes and reveals the selected tab', async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto(catalog)
  const strip = page.getByRole('tablist', { name: 'Facility category' })
  const rooms = strip.getByRole('tab', { name: 'Rooms & Huts' })
  const events = strip.getByRole('tab', { name: 'Pavilions & Events' })
  await expect(rooms).toHaveAttribute('aria-selected', 'true')

  const { x, y, width, height } = (await strip.boundingBox())!
  const touch = await context.newCDPSession(page)
  const touchY = Math.round(y + height / 2)
  const startX = Math.round(x + width - 12)
  const distance = Math.round(width - 24)
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: startX, y: touchY }] })
  for (let step = 1; step <= 8; step++) {
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ x: startX - Math.round(distance * step / 8), y: touchY }],
    })
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await touch.detach()
  await expect.poll(() => strip.evaluate(element => element.scrollLeft)).toBeGreaterThan(0)
  await expect(rooms).toHaveAttribute('aria-selected', 'true')
  expect(await page.evaluate(() => window.scrollX)).toBe(0)

  const selectedFits = () => strip.evaluate(element => {
    const bounds = element.getBoundingClientRect()
    const selected = element.querySelector('[aria-selected="true"]')!.getBoundingClientRect()
    return selected.left >= bounds.left - 1 && selected.right <= bounds.right + 1
  })
  await events.tap()
  await expect(events).toHaveAttribute('aria-selected', 'true')
  await expect.poll(selectedFits).toBe(true)
  await events.press('Home')
  await expect(rooms).toBeFocused()
  await expect(rooms).toHaveAttribute('aria-selected', 'true')
  await expect(rooms).toHaveCSS('outline-style', 'solid')
  await expect.poll(selectedFits).toBe(true)
  await rooms.press('End')
  await expect(events).toBeFocused()
  await expect(events).toHaveAttribute('aria-selected', 'true')
  await expect.poll(selectedFits).toBe(true)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(catalog + '?category=events')
  await expect(events).toHaveAttribute('aria-selected', 'true')
  await expect(strip).toHaveCSS('scroll-behavior', 'auto')
  await expect.poll(selectedFits).toBe(true)
  await page.setViewportSize({ width: 768, height: 1024 })
  await expect.poll(() => strip.evaluate(element => element.scrollLeft)).toBe(0)
  await page.setViewportSize({ width: 375, height: 812 })
  await expect.poll(selectedFits).toBe(true)
})

test('catalog and details Book Now retain the selected facility and reservation controls', async ({ page }) => {
  await page.goto(catalog + '?pax=99&visit=overnight')
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Amihan Teepee Room', exact: true }) })
  const book = card.getByRole('link', { name: 'Book Now for Amihan Teepee Room' })
  const href = await book.getAttribute('href')
  expect(href).toMatch(/^\/customer\/facilities\/book\?facility=\d+$/)
  await book.click()
  await expect(page.getByRole('heading', { name: 'Visit details' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Visit type' })).toBeVisible()
  await expect(page.getByText('Capacity · 4–6 Pax')).toBeVisible()

  await page.goto(catalog)
  await card.getByRole('link', { name: 'View Details for Amihan Teepee Room' }).click()
  const rates = page.getByRole('region', { name: 'Facility Rates' })
  await expect(rates.locator('form, input, button')).toHaveCount(0)
  await expect(rates.getByRole('link', { name: 'Book Now' })).toHaveAttribute('href', href!)
  await rates.getByRole('link', { name: 'Book Now' }).click()
  await expect(page).toHaveURL(href!)
  const continueToCharges = page.getByRole('button', { name: 'Continue to review costs' })
  await expect(continueToCharges).toBeDisabled()
  await page.getByRole('radio', { name: 'Overnight', exact: true }).check()
  await page.getByRole('button', { name: 'Next month' }).click()
  const day = page.locator('button[data-calendar-day]:enabled').first()
  await day.click()
  await expect(page.getByRole('region', { name: 'Your Visit' })).toContainText('2:00 PM')
  await expect(page.locator('button[data-calendar-day][aria-pressed="true"]').first()).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Overnight' })).toBeChecked()
  await expect(page.getByLabel('Number of guests (Pax)')).toHaveCount(0)
  await continueToCharges.click()
  await expect(page.getByRole('heading', { name: 'Review costs' })).toBeVisible()
})

test('facility rates fit one or two visit types and Book Now fills the panel', async ({ page }, info) => {
  const cases = [
    ['rooms', 'Amihan Teepee Room', ['Day Tour', 'Overnight']],
    ['cottages', 'Small Umbrella Cottage', ['Day Tour']],
    ['camping', 'Camping Tent', ['Overnight']],
  ] as const
  for (const [category, facility, visitTypes] of cases) {
    await page.goto(catalog + '?category=' + category)
    const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: facility, exact: true }) })
    await expect(card.locator('.facility-card-rate dt')).toHaveText([...visitTypes])
    for (const label of await card.locator('.facility-card-rate dt').all()) {
      await expect(label).toHaveCSS('color', 'rgb(19, 27, 12)')
      await expect(label.locator('svg')).toHaveCSS('color', 'rgb(7, 76, 42)')
    }
    for (const price of await card.locator('.facility-card-rate dd').all()) {
      await expect(price).toHaveCSS('color', 'rgb(7, 76, 42)')
    }
    const bookingHref = await card.getByRole('link', { name: 'Book Now for ' + facility }).getAttribute('href')
    await card.getByRole('link', { name: 'View Details for ' + facility }).click()
    const panel = page.getByRole('region', { name: 'Facility Rates' })
    const book = panel.getByRole('link', { name: 'Book Now' })
    const tiles = panel.locator('strong').locator('..')
    await expect(panel.getByText('Per facility')).toBeVisible()
    await expect(book).toHaveAttribute('href', bookingHref!)
    await expect(tiles).toHaveCount(visitTypes.length)
    for (const visit of visitTypes) {
      await expect(panel.getByText(visit, { exact: true })).toBeVisible()
      await expect(panel.getByText(visit === 'Day Tour' ? '6:00 AM – 5:00 PM' : '2:00 PM – 12:00 noon, next day')).toBeVisible()
    }
    for (const viewport of viewports) {
      await page.setViewportSize(viewport)
      await expectPageFits(page, facility + ' rates at ' + viewport.width)
      const { button, boxes } = await panel.evaluate(element => ({
        button: element.querySelector('a')!.getBoundingClientRect().toJSON(),
        boxes: Array.from(element.querySelectorAll('strong'), price => price.parentElement!.getBoundingClientRect().toJSON()),
      }))
      expect(button.height).toBeGreaterThanOrEqual(44)
      expect(boxes[0].left).toBeCloseTo(button.left, 0)
      expect(boxes.at(-1)!.right).toBeCloseTo(button.right, 0)
      if (boxes.length === 2) expect(boxes[0].top).toBeCloseTo(boxes[1].top, 0)
      if ([320, 768, 1440].includes(viewport.width)) {
        await panel.screenshot({ path: info.outputPath(category + '-' + viewport.width + '.png') })
      }
    }
  }
})

test('catalog uses the available width across supported viewports', async ({ page }, info) => {
  await page.goto(catalog)
  const tabs = page.getByRole('tablist', { name: 'Facility category' })
  const grid = page.getByRole('tabpanel').locator('.customer-facility-grid')
  const columns = () => grid.evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length)
  for (const viewport of [...viewports, { width: 425, height: 823 }]) {
    await page.setViewportSize(viewport)
    await expectPageFits(page, `Facilities at ${viewport.width}px`)
    const expected = viewport.width < 640 ? 1 : viewport.width < 1024 ? 2 : viewport.width < 1920 ? 3 : 4
    await expect.poll(columns).toBe(expected)
    const controls = tabs.getByRole('tab')
    const bounds = await controls.evaluateAll(elements => elements.map(element => {
      const { top, height } = element.getBoundingClientRect()
      return { top, height, wrap: getComputedStyle(element).whiteSpace }
    }))
    expect(new Set(bounds.map(tab => tab.top)).size).toBe(1)
    expect(await controls.locator('svg[aria-hidden="true"]').count()).toBe(bounds.length)
    for (const tab of bounds) {
      expect(tab.height).toBeGreaterThanOrEqual(44)
      expect(tab.wrap).toBe('nowrap')
    }
    if ([320, 425, 768, 1440].includes(viewport.width)) {
      await page.screenshot({ path: info.outputPath(`facilities-${viewport.width}.png`) })
    }
  }

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Collapse sidebar' }).click()
  await expect.poll(columns).toBe(4)
  await page.getByRole('button', { name: 'Expand sidebar' }).click()
  await expect.poll(columns).toBe(3)

  await page.setViewportSize({ width: 320, height: 568 })
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
  const lastCard = grid.getByRole('article').last()
  const details = lastCard.getByRole('link', { name: /^View Details/ })
  const book = lastCard.getByRole('link', { name: /^Book Now/ })
  const spotlight = page.locator('.customer-bottom-spotlight .customer-bottom-icon')
  const button = (await book.boundingBox())!
  expect(button.height).toBeGreaterThanOrEqual(44)
  expect(button.y + button.height).toBeLessThan((await spotlight.boundingBox())!.y)
  await details.focus()
  await page.keyboard.press('Tab')
  await expect(book).toBeFocused()
  await expect(book).toHaveCSS('outline-style', 'solid')
  await page.evaluate(() => { document.documentElement.style.fontSize = '125%' })
  await expectPageFits(page, 'Facilities at 320px with enlarged text')
})

test('cards keep the capacity on the cover and render only supported prices', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  await page.goto(catalog)
  const room = page.getByRole('article').filter({ hasText: 'Amihan Teepee Room' })
  const cover = room.locator('.facility-card-cover')
  await expect(cover.getByText('4–6 Pax')).toBeVisible()
  await expect(room.locator('dt')).toHaveText(['Day Tour', 'Overnight'])
  await expect(room.locator('dd')).toHaveText(['₱2,500', '₱3,500'])
  const longName = page.getByRole('heading', { name: 'Ligaya Nipa Huts 5 & 6 (Double Deck)', exact: true })
  const longCard = page.getByRole('article').filter({ has: longName })
  await expect(longName).toBeVisible()
  const cardBox = (await longCard.boundingBox())!
  const nameBox = (await longName.boundingBox())!
  expect(nameBox.x + nameBox.width).toBeLessThan(cardBox.x + cardBox.width)
  const previousCard = page.getByRole('article').filter({ hasText: 'Ligaya Nipa Huts 1–4' })
  const actionY = async (card: typeof longCard) => (await card.getByRole('link', { name: /^Book Now/ }).boundingBox())!.y
  expect(await actionY(longCard)).toBeCloseTo(await actionY(previousCard), 0)

  await page.getByRole('tab', { name: 'Pavilions & Events' }).click()
  const pavilion = page.getByRole('article').filter({ hasText: 'Pavilions 1 & 2' })
  await expect(pavilion.locator('dt')).toHaveText(['Overnight'])
  await expect(pavilion.locator('dd')).toHaveText(['₱2,500'])
})
