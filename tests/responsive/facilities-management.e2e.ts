import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { expectInsideViewport, expectPageFits, viewports } from './viewport'

const administrator = process.env.RESPONSIVE_ADMIN_STATE
const customer = process.env.RESPONSIVE_CUSTOMER_STATE
const path = '/admin/facilities'

test('facility list and grid share filters and fit mobile, tablet and desktop', async ({ browser }, info) => {
  test.skip(!administrator, 'Use an isolated administrator session.')
  test.setTimeout(90_000)
  const context = await browser.newContext({ storageState: administrator, hasTouch: true })
  const page = await context.newPage()
  try {
    await page.goto(path + '?page=2')
    const filters = page.getByRole('group', { name: 'Facility filters' })
    const toolbar = filters.getByRole('group', { name: 'Facility layout' })
    const listView = toolbar.getByRole('button', { name: 'List view' })
    const gridView = toolbar.getByRole('button', { name: 'Grid view' })
    const table = page.getByRole('table', { name: 'Managed facilities' })
    const grid = page.locator('.admin-facility-grid')
    const search = page.getByRole('searchbox', { name: 'Search facilities' })
    const details = page.getByRole('link', { name: 'View Details for Amihan Teepee Room' })
    await expect(details).toHaveText('')
    const linkTargets = () => page.getByRole('link', { name: /^View Details for / }).evaluateAll(links => links.map(link => link.getAttribute('href')))
    const gridColumns = () => grid.evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length)
    await expect(listView).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('14 facilities', { exact: true })).toBeVisible()
    expect(await filters.evaluate(element => element.nextElementSibling?.getAttribute('role'))).toBe('status')
    await expect(table).toBeVisible()
    await expect(table.getByRole('row').filter({ hasText: 'Amihan Teepee Room' })).toContainText('₱2,500.00')
    const listTargets = await linkTargets()
    const detailsPath = await details.getAttribute('href')

    const timeOrigin = await page.evaluate(() => performance.timeOrigin)
    await page.getByRole('button', { name: 'Rooms & Huts', exact: true }).click()
    await page.getByRole('button', { name: 'Active', exact: true }).click()
    await search.fill('Amihan')
    await expect(page.getByText('1 facility', { exact: true })).toBeVisible()
    const filteredUrl = page.url()
    expect(new URL(filteredUrl).searchParams.get('page')).toBe('2')
    await gridView.focus()
    await expect(gridView).toBeFocused()
    await expect(page.getByRole('tooltip', { name: 'Grid view' })).toBeVisible()
    await gridView.press('Enter')
    await expect(gridView).toHaveAttribute('aria-pressed', 'true')
    await expect(grid.getByRole('article')).toHaveCount(1)
    const amihan = grid.getByRole('article')
    await expect(amihan.getByRole('heading', { name: 'Amihan Teepee Room' })).toBeVisible()
    await expect(amihan).toContainText('Rooms & Huts')
    const coverSection = amihan.locator('.admin-facility-card-cover')
    await expect(coverSection).toContainText('Photo unavailable')
    await expect(coverSection.locator('.admin-facility-card-capacity')).toContainText('4–6 Pax')
    await expect(coverSection.locator('.admin-facility-card-status')).toHaveText('Active')
    await expect(amihan.locator('dt')).toHaveText(['Day Tour', 'Overnight'])
    await expect(amihan.locator('dd')).toHaveText(['₱2,500', '₱3,500'])
    await expect(details).toHaveAttribute('href', detailsPath!)
    await expect(details.locator('svg')).toBeVisible()
    await details.hover()
    await expect(details).toHaveCSS('text-decoration-line', 'none')
    await expect(page).toHaveURL(filteredUrl)
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin)

    await page.reload()
    await expect(gridView).toHaveAttribute('aria-pressed', 'true')
    await expect(search).toHaveValue('Amihan')
    await expect(page).toHaveURL(filteredUrl)
    await details.click()
    await expect(page).toHaveURL(new URL(detailsPath!, filteredUrl).href)
    await expect(page.getByRole('heading', { name: 'Amihan Teepee Room' })).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(filteredUrl)
    await expect(gridView).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'Inactive', exact: true }).click()
    await expect(page.getByText('No facilities match the current filters.')).toBeVisible()
    await search.fill('no matching facility 9f')
    await listView.click()
    await expect(listView).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('0 facilities', { exact: true })).toBeVisible()
    await page.reload()
    await expect(listView).toHaveAttribute('aria-pressed', 'true')

    await search.clear()
    for (const groupName of ['Category', 'Operational status']) {
      const options = filters.getByRole('group', { name: groupName }).getByRole('button')
      for (const option of await options.all()) {
        await option.click()
        await expect(option).toHaveAttribute('aria-pressed', 'true')
        await expect(options.and(page.locator('[aria-pressed=true]'))).toHaveCount(1)
      }
      await options.first().click()
    }
    await gridView.click()
    await expect(grid.getByRole('article')).toHaveCount(14)
    expect(await linkTargets()).toEqual(listTargets)
    const cottage = grid.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Big Umbrella Cottage' }) })
    await expect(cottage.locator('dt')).toHaveText(['Day Tour'])
    await expect(cottage.locator('dd')).toHaveText(['₱600'])
    for (const viewport of viewports) {
      await page.setViewportSize(viewport)
      const columns = viewport.width < 768 ? 1 : viewport.width < 1280 ? 2 : viewport.width < 1920 ? 3 : 4
      await expect.poll(gridColumns).toBe(columns)
      await expectPageFits(page, 'Facility grid')
      await filters.scrollIntoViewIfNeeded()
      await expectInsideViewport(filters)
      if (viewport.width === 1440 || viewport.width === 1920) {
        const [categoryBox, statusBox, toggleBox] = await Promise.all([
          filters.getByRole('group', { name: 'Category' }).boundingBox(),
          filters.getByRole('group', { name: 'Operational status' }).boundingBox(),
          toolbar.boundingBox(),
        ])
        expect(categoryBox!.x).toBeLessThan(statusBox!.x)
        expect(statusBox!.x).toBeLessThan(toggleBox!.x)
        expect(Math.abs(categoryBox!.y - statusBox!.y)).toBeLessThan(2)
        expect(Math.abs(toggleBox!.y + toggleBox!.height - statusBox!.y - statusBox!.height)).toBeLessThan(2)
      }
      if ([320, 820, 1440, 1920].includes(viewport.width)) {
        if (viewport.width === 320) await toolbar.scrollIntoViewIfNeeded()
        else await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
        await page.screenshot({ path: info.outputPath(`facilities-grid-${viewport.width}.png`) })
      }
      await listView.click()
      await expect(table).toBeVisible()
      await expectPageFits(page, 'Facility list')
      if ([320, 1440].includes(viewport.width)) {
        if (viewport.width === 320) await toolbar.scrollIntoViewIfNeeded()
        else await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
        await page.screenshot({ path: info.outputPath(`facilities-list-${viewport.width}.png`) })
      }
      await gridView.click()
    }
    await page.setViewportSize({ width: 1536, height: 900 })
    await expect.poll(gridColumns).toBe(3)
    await page.getByRole('button', { name: 'Collapse sidebar' }).click()
    await expect.poll(gridColumns).toBe(4)
    await page.getByRole('button', { name: 'Expand sidebar' }).click()
    await expect.poll(gridColumns).toBe(3)
    await page.evaluate(() => { document.documentElement.style.zoom = '1.25' })
    await expectPageFits(page, 'Facility grid at 125% scale')
    await page.evaluate(() => { document.documentElement.style.zoom = '' })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await listView.tap()
    await gridView.tap()
    await expect(grid).toBeVisible()
    await expect.poll(() => grid.locator('..').evaluate(element => getComputedStyle(element).animationName)).toBe('none')
    for (const button of [listView, gridView]) {
      const box = (await button.boundingBox())!
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
    }
    await page.getByRole('link', { name: 'Add Facility' }).click()
    await page.setViewportSize({ width: 320, height: 568 })
    await expectPageFits(page, 'facility editor')
    await expect(page.getByRole('heading', { name: 'Add Facility' })).toBeVisible()
  } finally {
    await context.close()
  }
})

test('seeded facilities stay synchronized across public and Customer catalogs', async ({ browser, page }, info) => {
  test.skip(!customer, 'Use an isolated Customer session.')
  const expected = [
    ['Rooms & Huts', 6, 'Amihan Teepee Room'],
    ['Day Tour Cottages', 4, 'Small Umbrella Cottage'],
    ['Camping', 3, 'Teepee Tent'],
    ['Pavilions & Events', 1, 'Pavilions 1 & 2'],
  ] as const
  await page.goto('/')
  for (const [category, count, name] of expected) {
    await page.getByRole('tab', { name: category }).click()
    const panel = page.getByRole('tabpanel', { name: category })
    await expect(panel.getByRole('article')).toHaveCount(count)
    await expect(panel.getByRole('heading', { name })).toBeVisible()
    const detailsButton = panel.getByRole('article').filter({ has: page.getByRole('heading', { name, exact: true }) })
      .getByRole('button', { name: 'View Details' })
    await detailsButton.scrollIntoViewIfNeeded()
    const openingScroll = await page.evaluate(() => scrollY)
    await detailsButton.click()
    const details = page.getByRole('dialog', { name, exact: true })
    const priceGrid = details.getByRole('definition').or(details.getByText('Rates are currently unavailable.'))
    await expect(priceGrid.first()).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(detailsButton).toBeFocused()
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(openingScroll)
  }
  await page.getByRole('tab', { name: 'Rooms & Huts' }).click()
  const rooms = page.getByRole('tabpanel', { name: 'Rooms & Huts' })
  const amihan = rooms.getByRole('article').filter({ hasText: 'Amihan Teepee Room' })
  await amihan.getByRole('button', { name: 'View Details' }).click()
  const booking = page.getByRole('link', { name: 'Book this facility' })
  await expect(booking).toHaveAttribute('href', /^\/sign-in\?facility=\d+$/)
  const selectionUrl = await booking.getAttribute('href')
  await page.goto(selectionUrl!)
  await expect(page.getByText('Selected facility: Amihan Teepee Room.', { exact: false })).toBeVisible()

  const context = await browser.newContext({ storageState: customer })
  const customerPage = await context.newPage()
  try {
    await customerPage.goto('/')
    await customerPage.getByRole('article').filter({ hasText: 'Amihan Teepee Room' }).getByRole('button', { name: 'View Details' }).click()
    await customerPage.getByRole('link', { name: 'Book this facility' }).click()
    await expect(customerPage).toHaveURL(new RegExp('/customer/facilities/book\\?facility=' + new URL(selectionUrl!, 'http://localhost').searchParams.get('facility') + '$'))
    await expect(customerPage.getByRole('heading', { name: 'Visit Details' })).toBeVisible()
    await customerPage.goto('/customer/facilities')
    for (const [category, count, name] of expected) {
      await customerPage.getByRole('tab', { name: category }).click()
      await expect(customerPage.locator('.customer-facility-grid article')).toHaveCount(count)
      await expect(customerPage.getByRole('heading', { name })).toBeVisible()
    }
    for (const viewport of [{ width: 320, height: 568 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
      await customerPage.setViewportSize(viewport)
      await expectPageFits(customerPage, 'Customer facilities')
      await customerPage.screenshot({ path: info.outputPath(`synchronized-catalog-${viewport.width}.png`) })
    }
  } finally {
    await context.close()
  }
})

test('facility edits and ordered gallery publish to both catalogs', async ({ browser, page, baseURL }, info) => {
  test.skip(!administrator || !customer || process.env.RESPONSIVE_FACILITY_WRITES !== '1', 'Use an isolated database and gallery directory.')
  test.setTimeout(160_000)
  const adminContext = await browser.newContext({ storageState: administrator, hasTouch: true })
  const customerContext = await browser.newContext({ storageState: customer })
  const admin = await adminContext.newPage()
  const visitor = await customerContext.newPage()
  const name = 'A QA Cottage ' + Date.now()
  const updatedName = name + ' updated'
  const cover = 'Cover photograph for ' + name
  const replacement = 'Replacement photograph for ' + name
  const uploadFixture = 'public/assets/resort-maps/pook-agos.png'
  const alternateFixture = 'public/assets/resort-maps/pook-balete.png'
  try {
    await page.goto(path)
    await expect(page).toHaveURL(/\/sign-in/)
    await admin.goto(path + '/new')
    await admin.getByLabel('Facility name').fill(name)
    await admin.getByLabel('Category').selectOption('cottages')
    await admin.getByLabel('Minimum Pax').fill('3')
    await admin.getByLabel('Maximum Pax').fill('8')
    await admin.getByLabel('Description', { exact: true }).fill('Resort facility management test')
    await admin.getByLabel('Inclusions, one per line').fill('Covered table')
    await admin.getByLabel('Resort access, one per line').fill('Shared kitchen')
    await admin.getByRole('button', { name: 'Add Facility' }).click()
    await expect(admin.getByText(/Set a Day Tour or Overnight rate/)).toBeVisible()
    await admin.getByLabel('Day Tour rate').fill('725.50')
    await admin.getByRole('button', { name: 'Add Facility' }).click()
    await expect(admin.getByText('Facility saved.')).toBeVisible()
    const detail = new URL(admin.url()).pathname
    const id = detail.split('/').at(-1)!
    const clientDetail = '/customer/facilities/' + id
    await admin.getByRole('link', { name: 'Edit Details' }).click()
    await admin.getByLabel('Facility name').fill(updatedName)
    await admin.getByLabel('Minimum Pax').fill('4')
    await admin.getByLabel('Maximum Pax').fill('9')
    await admin.getByLabel('Day Tour rate').fill('850.25')
    await admin.getByRole('button', { name: 'Save Changes' }).click()
    await expect(admin.getByText('Facility saved.')).toBeVisible()
    await admin.reload()
    await expect(admin.getByRole('heading', { name: updatedName })).toBeVisible()
    await expect(admin.getByText('₱850.25')).toBeVisible()
    await expect(admin.getByRole('heading', { name: 'Facility inclusions' })).toBeVisible()
    await expect(admin.getByText('Overnight', { exact: true })).toHaveCount(0)

    const gallery = admin.getByRole('region', { name: 'Photographs' })
    const dialog = admin.getByRole('dialog')
    const fileInput = dialog.getByLabel('Photo file', { exact: true })
    const preview = dialog.getByRole('img', { name: 'Final crop preview' })
    const upload = dialog.getByRole('button', { name: 'Upload Photo' })
    const description = dialog.getByRole('textbox', { name: /Photo description/ })
    const zoomIn = dialog.getByRole('button', { name: 'Zoom in' })
    const resizeRight = dialog.getByRole('button', { name: 'Resize right edge' })
    const galleryUpload = gallery.getByRole('button', { name: 'Upload Photo' })
    const saveStatus = gallery.getByRole('status').filter({ hasText: /^(Saving…|Saved)$/ })
    await galleryUpload.click()
    await fileInput.setInputFiles({ name: 'invalid.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') })
    await expect(dialog.getByRole('alert')).toContainText('valid JPG, PNG, or WebP')
    await fileInput.setInputFiles({ name: 'large.png', mimeType: 'image/png', buffer: Buffer.alloc(4 * 1024 * 1024 + 1) })
    await expect(dialog.getByRole('alert')).toContainText('4 MB or smaller')
    await fileInput.setInputFiles(uploadFixture)
    await expect(preview).toBeVisible()
    const crop = dialog.getByRole('button', { name: 'Move crop selection' })
    await expect(upload).toBeEnabled()
    await expect(dialog.getByText('Recommended aspect ratio: 16:9')).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Apply Crop' })).toHaveCount(0)
    const fullSelection = await crop.getAttribute('style')
    await resizeRight.press('Shift+ArrowLeft')
    await resizeRight.press('Shift+ArrowLeft')
    await dialog.getByRole('button', { name: 'Resize bottom edge' }).press('Shift+ArrowUp')
    const beforePan = await preview.evaluate(image => image.style.left)
    await crop.focus()
    await crop.press('Shift+ArrowRight')
    expect(await preview.evaluate(image => image.style.left)).not.toBe(beforePan)
    const zone = (await crop.boundingBox())!
    const beforePointerPan = await preview.evaluate(image => image.style.top)
    await admin.mouse.move(zone.x + zone.width / 2, zone.y + zone.height / 2)
    await admin.mouse.down()
    await admin.mouse.move(zone.x + zone.width / 2, zone.y + zone.height / 2 + 30, { steps: 8 })
    await admin.mouse.up()
    expect(await preview.evaluate(image => image.style.top)).not.toBe(beforePointerPan)
    await dialog.getByRole('button', { name: 'Rotate right', exact: true }).click()
    await expect(preview).toHaveAttribute('style', /rotate\(90deg\)/)
    await dialog.getByRole('button', { name: 'Reset Crop' }).click()
    await expect(dialog.getByText('100%', { exact: true })).toBeVisible()
    await expect(preview).toHaveAttribute('style', /rotate\(0deg\)/)
    await expect(crop).toHaveAttribute('style', fullSelection!)
    await zoomIn.click()
    await dialog.getByRole('button', { name: 'Rotate right', exact: true }).click()
    const uploadEndpoint = '**/api/admin/facilities/' + id + '/photos'
    await admin.route(uploadEndpoint, route => route.fulfill({ status: 500, json: { error: 'Test upload failure.' } }), { times: 1 })
    await upload.click()
    await expect(dialog.getByRole('alert')).toHaveText('Test upload failure.')
    await expect(dialog.getByText('125%', { exact: true })).toBeVisible()
    await expect(description).toHaveValue('')
    await upload.click()
    await expect(gallery.getByRole('img', { name: updatedName, exact: true })).toBeVisible()
    await expect(gallery.getByText(updatedName, { exact: true })).toHaveCount(0)
    await expect(galleryUpload).toBeFocused()

    await galleryUpload.click()
    const dropped = await admin.evaluateHandle(data => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([new Uint8Array(data)], 'dropped.png', { type: 'image/png' }))
      return transfer
    }, Array.from(await readFile(alternateFixture)))
    await dialog.getByRole('button', { name: 'Choose photo file' }).dispatchEvent('drop', { dataTransfer: dropped })
    await dropped.dispose()
    await expect(preview).toBeVisible()
    await description.fill(cover)
    await upload.click()
    await expect(gallery.getByRole('img', { name: cover })).toBeVisible()
    const cards = gallery.getByRole('article')
    await cards.last().getByRole('button', { name: 'Set as cover' }).click()
    await expect(cards.last().getByText('Cover Photo', { exact: true })).toBeVisible()
    const timeOrigin = await admin.evaluate(() => performance.timeOrigin)
    await admin.setViewportSize({ width: 1440, height: 900 })
    const grip = cards.first().getByRole('button', { name: /Reorder/ })
    const mouseDrag = async () => {
      await gallery.scrollIntoViewIfNeeded()
      const from = (await grip.boundingBox())!
      const to = (await cards.last().boundingBox())!
      await admin.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
      await admin.mouse.down()
      await admin.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 })
      await admin.mouse.up()
    }

    let release!: () => void
    const unblocked = new Promise<void>(resolve => { release = resolve })
    await admin.route(uploadEndpoint, async route => {
      await unblocked
      await route.fulfill({ status: 500, json: { error: 'Test order failure.' } })
    }, { times: 1 })
    try {
      await mouseDrag()
      await expect(cards.first()).toContainText(cover)
      await expect(saveStatus).toHaveText('Saving…')
    } finally {
      release()
    }
    await expect(gallery.getByRole('alert')).toHaveText('Test order failure.')
    await expect(cards.last()).toContainText(cover)
    await mouseDrag()
    await expect(saveStatus).toHaveText('Saved')
    await expect(cards.first()).toContainText(cover)
    await gallery.getByRole('button', { name: 'Undo' }).click()
    await expect(cards.last()).toContainText(cover)
    await expect(saveStatus).toHaveText('Saved')

    await expect(grip).toBeEnabled()
    await grip.focus()
    await grip.press('Space')
    await expect(grip).toHaveAttribute('aria-pressed', 'true')
    // The keyboard sensor can attach after the grip reports its pressed state.
    await expect(async () => {
      await admin.keyboard.press('ArrowRight')
      await expect(admin.getByText('Position 2 of 2.', { exact: true })).toBeAttached({ timeout: 500 })
    }).toPass({ timeout: 5_000 })
    await admin.keyboard.press('Space')
    await expect(cards.first()).toContainText(cover)
    await expect(saveStatus).toHaveText('Saved')
    expect(await admin.evaluate(() => performance.timeOrigin)).toBe(timeOrigin)
    await admin.reload()
    await expect(cards.first()).toContainText(cover)
    await admin.setViewportSize({ width: 390, height: 844 })
    await gallery.scrollIntoViewIfNeeded()
    const gripBox = (await grip.boundingBox())!
    const targetBox = (await cards.last().boundingBox())!
    const touch = await adminContext.newCDPSession(admin)
    const x = gripBox.x + gripBox.width / 2
    const y = gripBox.y + gripBox.height / 2
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    for (let step = 1; step <= 12; step++) {
      const t = step / 12
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove',
        touchPoints: [{ x: x + (targetBox.x + targetBox.width / 2 - x) * t, y: y + (targetBox.y + targetBox.height / 2 - y) * t }] })
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await touch.detach()
    await expect(cards.last()).toContainText(cover)
    await expect(saveStatus).toHaveText('Saved')

    await cards.first().getByRole('button', { name: 'Edit description' }).click()
    await description.fill('A temporary caption')
    await dialog.getByRole('button', { name: 'Save Description' }).click()
    await expect(cards.first().getByRole('img', { name: 'A temporary caption' })).toBeVisible()
    await cards.first().getByRole('button', { name: 'Edit description' }).click()
    await description.clear()
    await dialog.getByRole('button', { name: 'Save Description' }).click()
    await expect(cards.first().getByRole('img', { name: updatedName })).toBeVisible()

    const menu = async (which: 'first' | 'last', action: string) => {
      await cards[which]().getByRole('button', { name: 'More photo actions' }).click()
      await admin.getByRole('menuitem', { name: action }).click()
    }
    const firstImage = cards.first().getByRole('img', { name: updatedName, exact: true })
    const previousCrop = await firstImage.getAttribute('src')
    await menu('first', 'Adjust crop')
    await expect(dialog.getByText('100%', { exact: true })).toBeVisible()
    await expect(preview).toHaveAttribute('style', /rotate\(90deg\)/)
    await resizeRight.press('Shift+ArrowLeft')
    for (const viewport of [...viewports, { width: 740, height: 390 }]) {
      await admin.setViewportSize(viewport)
      await expectPageFits(admin, 'Facility photo editor')
      await expectInsideViewport(dialog)
      expect((await dialog.boundingBox())!.x).toBeGreaterThanOrEqual(8)
      await expectInsideViewport(dialog.getByRole('button', { name: 'Save Crop' }))
      if ([320, 820, 1440].includes(viewport.width)) await admin.screenshot({ path: info.outputPath('photo-editor-' + viewport.width + '.png') })
    }
    await admin.setViewportSize({ width: 320, height: 568 })
    const previewFrame = preview.locator('..')
    await previewFrame.scrollIntoViewIfNeeded()
    await expectInsideViewport(previewFrame)
    await dialog.getByRole('button', { name: 'Save Crop' }).click()
    await expect(firstImage).not.toHaveAttribute('src', previousCrop!)
    await expect(cards.first().getByText('1 of 2', { exact: true })).toBeVisible()
    await expect(cards.last().getByText('2 of 2', { exact: true })).toBeVisible()
    for (const viewport of viewports) {
      await admin.setViewportSize(viewport)
      await expectPageFits(admin, 'Facility photo gallery')
      await expect.poll(() => admin.locator('section[aria-labelledby="facility-title"]').evaluate(element => {
        const main = element.parentElement!
        const style = getComputedStyle(main)
        return Math.abs(element.getBoundingClientRect().width - (main.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)))
      })).toBeLessThanOrEqual(1)
      if ([320, 820, 1440].includes(viewport.width)) {
        await gallery.scrollIntoViewIfNeeded()
        await admin.screenshot({ path: info.outputPath('photo-gallery-' + viewport.width + '.png') })
      }
    }
    await menu('last', 'Replace photo')
    await fileInput.setInputFiles(uploadFixture)
    await expect(preview).toBeVisible()
    const concurrentAdmin = await adminContext.newPage()
    try {
      await concurrentAdmin.goto(detail)
      const concurrentGallery = concurrentAdmin.getByRole('region', { name: 'Photographs' })
      await concurrentGallery.getByRole('article').last().getByRole('button', { name: 'Edit description' }).click()
      await concurrentAdmin.getByRole('textbox', { name: /Photo description/ }).fill('Edited in another tab')
      await concurrentAdmin.getByRole('button', { name: 'Save Description' }).click()
      await expect(concurrentGallery.getByRole('img', { name: 'Edited in another tab' })).toBeVisible()
    } finally {
      await concurrentAdmin.close()
    }
    await dialog.getByRole('button', { name: 'Replace Photo' }).click()
    await expect(dialog.getByRole('alert')).toHaveText('The gallery changed. Close and reopen this editor.')
    await expect(dialog.getByRole('button', { name: 'Replace Photo' })).toBeDisabled()
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await menu('last', 'Replace photo')
    await fileInput.setInputFiles(uploadFixture)
    await description.fill(replacement)
    await expect(preview).toBeVisible()
    const originalSize = await preview.evaluate(async (image: HTMLImageElement) => {
      await image.decode()
      return [image.naturalWidth, image.naturalHeight]
    })
    await resizeRight.press('Shift+ArrowLeft')
    const previewSize = await preview.evaluate((image: HTMLImageElement) => [
      Math.round(image.naturalWidth * 100 / parseFloat(image.style.width)),
      Math.round(image.naturalHeight * 100 / parseFloat(image.style.height)),
    ])
    expect(previewSize).toEqual([originalSize[0] - 10, originalSize[1]])
    await dialog.getByRole('button', { name: 'Replace Photo' }).click()
    const coverImage = cards.last().getByRole('img', { name: replacement })
    await expect(coverImage).toBeVisible()
    await expect(cards.last().getByText('Cover Photo', { exact: true })).toBeVisible()
    const source = await coverImage.getAttribute('src')
    expect((await page.request.get(source!)).headers()['content-type']).toBe('image/jpeg')
    expect(await coverImage.evaluate((image: HTMLImageElement) => image.decode().then(() => [image.naturalWidth, image.naturalHeight]))).toEqual(previewSize)
    await expect(coverImage).toHaveCSS('object-fit', 'cover')
    const coverUrl = new URL(source!, baseURL).href
    const firstUrl = new URL((await firstImage.getAttribute('src'))!, baseURL).href
    await menu('last', 'View photo')
    const savedPreview = admin.getByRole('dialog', { name: 'Photo preview' })
    await expect(savedPreview.getByRole('img', { name: replacement })).toHaveCSS('object-fit', 'contain')
    await expect(savedPreview.getByRole('img', { name: replacement })).toHaveJSProperty('src', coverUrl)
    await savedPreview.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(cards.last().getByRole('button', { name: 'More photo actions' })).toBeFocused()

    await admin.goto(path)
    await admin.getByRole('button', { name: 'Grid view' }).click()
    const adminCard = admin.getByRole('article').filter({ has: admin.getByRole('heading', { name: updatedName, exact: true }) })
    await expect(adminCard.getByRole('img', { name: replacement })).toHaveJSProperty('src', coverUrl)
    await adminCard.getByRole('img', { name: replacement }).evaluate((image: HTMLImageElement) => image.decode())
    await expect(adminCard.locator('dd')).toHaveText(['₱850.25'])
    await expect(adminCard.locator('.admin-facility-card-photo img')).toHaveCSS('object-fit', 'cover')
    await adminCard.screenshot({ path: info.outputPath('facility-grid-cover.png') })
    await adminCard.getByRole('link', { name: 'View Details for ' + updatedName }).click()
    await expect(coverImage).toBeVisible()

    await visitor.goto('/customer/facilities?category=cottages')
    const customerCard = visitor.getByRole('article').filter({ hasText: updatedName })
    await expect(customerCard.getByRole('img', { name: replacement })).toHaveJSProperty('src', coverUrl)
    await expect(customerCard.getByRole('img', { name: replacement })).toHaveCSS('object-fit', 'cover')
    await expect(customerCard.locator('.facility-card-cover')).toContainText('4–9 Pax')
    await expect(customerCard.locator('dt')).toHaveText(['Day Tour'])
    await expect(customerCard.locator('dd')).toHaveText(['₱850.25'])
    await visitor.goto(clientDetail)
    await expect(visitor.getByRole('heading', { name: updatedName })).toBeVisible()
    await expect(visitor.getByText('4–9 Pax', { exact: true })).toBeVisible()
    await expect(visitor.getByText('₱850.25', { exact: true })).toBeVisible()
    const customerGallery = visitor.getByRole('region', { name: updatedName + ' photo gallery' })
    await expect(customerGallery.getByRole('img').first()).toHaveJSProperty('src', firstUrl)
    const customerSlide = customerGallery.getByRole('img', { name: replacement })
    await expect(customerSlide).toHaveJSProperty('src', coverUrl)
    await expect(customerSlide).toHaveCSS('object-fit', 'cover')
    const coverThumbnail = customerGallery.getByRole('button', { name: /^Show photo/ }).last()
    await expect(coverThumbnail.locator('img')).toHaveCSS('object-fit', 'cover')
    await coverThumbnail.click()
    await expect(coverThumbnail).toHaveAttribute('aria-current', 'true')
    await expect(customerSlide).toBeInViewport()
    for (const viewport of [viewports[0], viewports[7], viewports[13]]) {
      await visitor.setViewportSize(viewport)
      await expectPageFits(visitor, 'Customer Facility Details gallery')
    }
    await page.goto('/')
    await page.getByRole('tab', { name: 'Day Tour Cottages' }).click()
    const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: updatedName, exact: true }) })
    await expect(card.getByRole('img', { name: replacement })).toBeVisible()
    await expect(card.getByRole('img', { name: replacement })).toHaveCSS('object-fit', 'cover')
    await card.getByRole('button', { name: 'View Details' }).click()
    const publicDetails = page.getByRole('dialog', { name: updatedName, exact: true })
    const publicPhoto = publicDetails.getByRole('img', { name: replacement })
    const thumbnails = publicDetails.getByRole('group', { name: 'Choose a photo' }).getByRole('button')
    await expect(publicPhoto).toHaveJSProperty('src', coverUrl)
    await expect(publicPhoto).toHaveCSS('object-fit', 'cover')
    await expect(thumbnails.first().locator('img')).toHaveJSProperty('src', firstUrl)
    const coverThumbnailButton = await thumbnails.evaluateAll(buttons => buttons.findIndex(button => button.getAttribute('aria-current') === 'true'))
    expect(coverThumbnailButton).toBeGreaterThanOrEqual(0)
    await thumbnails.first().click()
    await expect(thumbnails.first()).toHaveAttribute('aria-current', 'true')
    await expect(publicDetails.getByRole('img').first()).toHaveJSProperty('src', firstUrl)
    await thumbnails.nth(coverThumbnailButton).click()
    await expect(publicPhoto).toBeVisible()
    await expect(publicDetails.getByRole('definition')).toContainText('₱850.25')
    await expect(publicDetails.getByText('Overnight', { exact: true })).toHaveCount(0)
    await expect(publicDetails.getByText('Covered table')).toBeVisible()
    await expect(publicDetails.getByText('Shared kitchen')).toBeVisible()
    const bookFacility = publicDetails.getByRole('link', { name: 'Book this facility' })
    await expect(bookFacility).toHaveAttribute('href', '/sign-in?facility=' + id)
    const closeDetails = publicDetails.getByRole('button', { name: 'Close facility details' })
    const publicScroll = publicDetails.locator('[data-slot="facility-dialog-scroll"]')
    for (const width of [320, 375, 425, 768, 1024, 1440, 1920, 2560]) {
      await page.setViewportSize({ width, height: width < 640 ? 568 : 900 })
      await expectInsideViewport(publicDetails)
      await expectInsideViewport(bookFacility)
      await expectInsideViewport(closeDetails)
      await expect.poll(() => publicScroll.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1)
      if ([375, 768, 1440].includes(width)) await publicDetails.screenshot({ path: info.outputPath('public-facility-' + width + '.png') })
    }
    const enlargePhoto = publicDetails.getByRole('button', { name: 'Enlarge photo: ' + replacement })
    await enlargePhoto.click()
    const fullSizePhoto = page.getByRole('dialog', { name: 'Full-size photo · ' + updatedName })
    await expect(fullSizePhoto.getByRole('img', { name: replacement })).toHaveCSS('object-fit', 'contain')
    await page.keyboard.press('Escape')
    await expect(enlargePhoto).toBeFocused()
    await closeDetails.click()
    await page.getByRole('button', { name: 'View Photos', exact: true }).click()
    const galleryImage = page.getByRole('dialog').getByRole('img', { name: replacement })
    await expect(galleryImage).toHaveJSProperty('src', coverUrl)
    await expect(galleryImage).toHaveCSS('object-fit', 'cover')

    await menu('last', 'Remove photo')
    await admin.getByRole('alertdialog').getByRole('button', { name: 'Keep Photo' }).click()
    await expect(coverImage).toBeVisible()
    await menu('last', 'Remove photo')
    await admin.getByRole('alertdialog').getByRole('button', { name: 'Remove Photo' }).click()
    await expect(cards).toHaveCount(1)
    await expect(cards.first().getByText('Cover Photo', { exact: true })).toBeVisible()
    expect((await page.request.get(source!)).status()).toBe(404)
    const forbidden = await page.request.post(`/api/admin/facilities/${id}/photos`, {
      headers: { origin: new URL(baseURL!).origin }, multipart: { operation: 'remove' }, maxRedirects: 0,
    })
    expect([303, 307]).toContain(forbidden.status())
    expect(forbidden.headers().location).toContain('/sign-in')

    await admin.getByRole('link', { name: 'Edit Details' }).click()
    await admin.getByLabel('Operational status').selectOption('maintenance')
    await admin.getByRole('button', { name: 'Save Changes' }).click()
    await expect(admin.getByText('Facility saved.')).toBeVisible()
    await admin.goto(path + '?status=maintenance')
    await expect(adminCard.locator('.admin-facility-card-status')).toHaveText('Maintenance')
    await adminCard.getByRole('link', { name: 'View Details for ' + updatedName }).click()
    await visitor.goto(clientDetail)
    const rates = visitor.getByRole('region', { name: 'Facility Rates' })
    await expect(rates.getByText('This facility is undergoing maintenance.')).toBeVisible()
    await expect(rates.getByRole('link', { name: 'Book Now' })).toHaveCount(0)
    await admin.getByRole('link', { name: 'Edit Details' }).click()
    await admin.getByLabel('Operational status').selectOption('inactive')
    await admin.getByRole('button', { name: 'Save Changes' }).click()
    await expect(admin.getByText('Facility saved.')).toBeVisible()
    await admin.goto(path + '?status=inactive')
    await expect(adminCard.locator('.admin-facility-card-status')).toHaveText('Inactive')
    await visitor.goto('/customer/facilities?category=cottages')
    await expect(visitor.getByRole('heading', { name: updatedName })).toBeHidden()
    await page.goto('/')
    await page.getByRole('tab', { name: 'Day Tour Cottages' }).click()
    await expect(page.getByRole('heading', { name: updatedName })).toBeHidden()
  } finally {
    await adminContext.close()
    await customerContext.close()
  }
})
