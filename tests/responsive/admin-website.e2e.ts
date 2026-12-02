import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectInsideViewport, expectPageFits, viewports } from './viewport'

const adminState = process.env.RESPONSIVE_ADMIN_STATE
const tabs = ['Branding', 'Landing Page', 'Explore the Park', 'Location & Map', 'Sign-in/Sign-Up']
const assetPath = 'public/assets/resort-maps/pook-agos.png'
const uploaded = /\/api\/public\/website-photos\/[a-f0-9-]+\.(?:jpg|png)$/

for (const viewport of viewports) {
  test.describe(`${viewport.width}px`, () => {
    test.use({ viewport, storageState: adminState, isMobile: viewport.width < 768, hasTouch: viewport.width < 1280 })
    test('website tabs fit the workspace without a document reload', async ({ page }, info) => {
      test.skip(!adminState, 'Configure an isolated Administrator session.')
      await page.goto('/admin/website')
      await expect(page.getByRole('heading', { name: 'Website', exact: true })).toBeVisible()
      const tabList = page.getByRole('tablist', { name: 'Website sections' })
      await expect(page.getByRole('textbox', { name: 'Website Name' })).not.toHaveValue('')
      if (viewport.width === 320 || viewport.width === 1440) {
        await page.screenshot({ path: info.outputPath('website-branding.png'), fullPage: true })
      }
      const timeOrigin = await page.evaluate(() => performance.timeOrigin)
      for (const name of tabs) {
        const tab = tabList.getByRole('tab', { name, exact: true })
        await tab.click()
        await expect(tab).toHaveAttribute('aria-selected', 'true')
        await expectPageFits(page, name)
        const panel = (await page.locator('[role=tabpanel]:visible .admin-card').first().boundingBox())!
        const header = (await page.locator('.admin-header').boundingBox())!
        expect(Math.abs(panel.x + panel.width - header.x - header.width)).toBeLessThan(2)
        if ((name === 'Landing Page' && viewport.width === 1920) || (name === 'Explore the Park' && viewport.width === 820) ||
          (name === 'Location & Map' && viewport.width === 390)) {
          const activePanel = page.locator('[role=tabpanel]:visible')
          await activePanel.locator('img').evaluateAll(images => images.forEach(image => image.setAttribute('loading', 'eager')))
          await expect(activePanel.locator('[aria-busy=true]')).toHaveCount(0)
          await page.screenshot({ path: info.outputPath('website.png'), fullPage: true })
        }
      }
      expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin)
      if (viewport.width === 390) {
        await page.getByRole('button', { name: 'Upload Photo' }).tap()
        const dialog = page.getByRole('dialog', { name: 'Upload photo' })
        await dialog.getByLabel('Photo file', { exact: true }).setInputFiles(assetPath)
        await expect(dialog.getByRole('img', { name: 'Final crop preview' })).toBeVisible()
        await expectInsideViewport(dialog)
        await dialog.getByRole('button', { name: 'Cancel' }).tap()
        await page.getByRole('alertdialog', { name: 'Discard photo edits?' }).getByRole('button', { name: 'Discard edits' }).tap()
        await expect(dialog).toBeHidden()
      }
    })
  })
}

async function saveNewPhoto(photoPanel: Locator, page: Page, replace: boolean, caption?: string,
  file: Parameters<Locator['setInputFiles']>[0] = assetPath) {
  await photoPanel.getByRole('button', { name: replace ? 'Replace photo' : 'Upload Photo', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: replace ? 'Replace photo' : 'Upload photo' })
  await expectInsideViewport(dialog)
  await dialog.getByLabel('Photo file', { exact: true }).setInputFiles(file)
  const preview = dialog.getByRole('img', { name: 'Final crop preview' })
  await expect(preview).toBeVisible()
  const originalSize = await preview.evaluate(async (image: HTMLImageElement) => {
    await image.decode()
    return [image.naturalWidth, image.naturalHeight]
  })
  if (caption) await dialog.getByLabel(/Photo description/).fill(caption)
  await dialog.getByRole('button', { name: replace ? 'Replace Photo' : 'Upload Photo', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(photoPanel.getByText(replace ? 'Photo replaced.' : 'Photo uploaded.', { exact: true })).toBeVisible()
  return originalSize
}

test('the shared cropper selects the whole photo and supports freeform handles and touch', async ({ browser, baseURL }, info) => {
  test.skip(!adminState, 'Configure an isolated Administrator session.')
  const context = await browser.newContext({ baseURL, storageState: adminState, hasTouch: true, viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  try {
    await page.goto('/admin/website')
    await page.getByRole('tab', { name: 'Location & Map' }).click()
    const map = page.getByRole('region', { name: 'Pook Agos' })
    const saved = await map.getByRole('img').first().getAttribute('src')
    await map.getByRole('button', { name: 'Replace photo', exact: true }).click()
    const editor = page.getByRole('dialog', { name: 'Replace photo' })
    const file = editor.getByLabel('Photo file', { exact: true })
    const photo = editor.locator('[data-crop-image]')
    const workspace = editor.getByRole('group', { name: 'Crop workspace' })
    const preview = editor.getByRole('img', { name: 'Final crop preview' })
    const frame = preview.locator('..')
    const move = editor.getByRole('button', { name: 'Move crop selection' })
    const replace = editor.getByRole('button', { name: 'Replace Photo', exact: true })
    await expect(replace).toBeDisabled()
    for (const [width, height] of [[480, 480], [320, 640], [640, 480], [640, 360]]) {
      const png = await page.evaluate(([w, h]) => {
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const pixels = canvas.getContext('2d')!
        pixels.fillStyle = '#14563a'
        pixels.fillRect(0, 0, w, h)
        pixels.fillStyle = '#edb754'
        pixels.fillRect(w / 2, 0, w / 2, h)
        return canvas.toDataURL().split(',')[1]
      }, [width, height])
      await file.setInputFiles({ name: 'crop-test.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
      await expect(preview).toBeVisible()
      await expect(editor.getByText('Recommended aspect ratio: Original image proportions')).toBeVisible()
      await expect(editor.getByText('Other image proportions are supported.')).toBeVisible()
      await expect(replace).toBeEnabled()
      await expect.poll(async () => (await photo.boundingBox())!.width / (await photo.boundingBox())!.height).toBeCloseTo(width / height, 2)
      await expect.poll(async () => (await frame.boundingBox())!.width / (await frame.boundingBox())!.height).toBeCloseTo(width / height, 2)
      expect(await move.evaluate(element => [element.style.width, element.style.height])).toEqual(['100%', '100%'])
      expect(await workspace.evaluate(element => {
        const box = element.getBoundingClientRect()
        const image = element.querySelector('[data-crop-image]')!.getBoundingClientRect()
        return image.left >= box.left && image.top >= box.top && image.right <= box.right && image.bottom <= box.bottom
      })).toBe(true)
    }
    const originalStyle = await preview.getAttribute('style')
    const drag = async (name: string, dx: number, dy: number) => {
      const button = editor.getByRole('button', { name, exact: true })
      await button.scrollIntoViewIfNeeded()
      const box = (await button.boundingBox())!
      const x = box.x + box.width / 2, y = box.y + box.height / 2
      const before = await move.getAttribute('style')
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + dx, y + dy, { steps: 5 })
      await page.mouse.up()
      await expect(move).not.toHaveAttribute('style', before!)
    }
    for (const [handle, x, y] of [
      ['top-left corner', 10, 10], ['top edge', 0, 10], ['top-right corner', -10, 10], ['right edge', -10, 0],
      ['bottom-right corner', -10, -10], ['bottom edge', 0, -10], ['bottom-left corner', 10, -10], ['left edge', 10, 0],
    ] as const) await drag('Resize ' + handle, x, y)
    await drag('Move crop selection', -8, -8)
    expect(await preview.getAttribute('style')).not.toBe(originalStyle)
    await editor.getByRole('button', { name: 'Zoom in' }).click()
    await expect(editor.getByText('125%', { exact: true })).toBeVisible()
    await editor.getByRole('button', { name: 'Zoom out' }).click()
    await editor.getByRole('button', { name: 'Rotate left' }).click()
    await expect(preview).toHaveAttribute('style', /rotate\(270deg\)/)
    await editor.getByRole('button', { name: 'Rotate right' }).click()
    await expect(preview).toHaveAttribute('style', /rotate\(0deg\)/)
    await editor.getByRole('button', { name: 'Reset Crop' }).click()
    await expect(preview).toHaveAttribute('style', originalStyle!)
    await expect(editor.getByRole('button', { name: 'Apply Crop' })).toHaveCount(0)
    await expect(replace).toBeEnabled()
    await editor.getByRole('button', { name: 'Resize top edge' }).press('Shift+ArrowDown')

    await page.setViewportSize({ width: 390, height: 844 })
    const handle = editor.getByRole('button', { name: 'Resize right edge' })
    await handle.scrollIntoViewIfNeeded()
    const touchBox = (await handle.boundingBox())!
    const x = touchBox.x + touchBox.width / 2, y = touchBox.y + touchBox.height / 2
    const before = await move.getAttribute('style')
    const touch = await context.newCDPSession(page)
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 15, y }] })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await touch.detach()
    await expect(move).not.toHaveAttribute('style', before!)
    await expectPageFits(page, 'touch crop workspace')
    await expectInsideViewport(editor)
    await editor.screenshot({ path: info.outputPath('touch-crop.png') })
    await editor.getByRole('button', { name: 'Cancel' }).tap()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Discard edits' }).tap()
    await expect(editor).toBeHidden()
    await expect(map.getByRole('img').first()).toHaveAttribute('src', saved!)
  } finally {
    await context.close()
  }
})

test('website name persists and refreshes open public and portal pages', async ({ browser, baseURL }) => {
  const customerState = process.env.RESPONSIVE_CUSTOMER_STATE
  test.skip(!adminState || !customerState || process.env.RESPONSIVE_WEBSITE_WRITES !== '1', 'Use isolated Administrator and Customer sessions.')
  test.setTimeout(60_000)
  const admin = await browser.newContext({ baseURL, storageState: adminState, viewport: { width: 1440, height: 900 } })
  const customer = await browser.newContext({ baseURL, storageState: customerState, viewport: { width: 1440, height: 900 } })
  const visitor = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } })
  try {
    const editor = await admin.newPage()
    const workspace = await admin.newPage()
    const portal = await customer.newPage()
    const landing = await visitor.newPage()
    const signIn = await visitor.newPage()
    const signUp = await visitor.newPage()
    await Promise.all([editor.goto('/admin/website'), workspace.goto('/admin/facilities'), portal.goto('/customer'),
      landing.goto('/'), signIn.goto('/sign-in'), signUp.goto('/sign-up')])
    const input = editor.getByRole('textbox', { name: 'Website Name' })
    const original = await input.inputValue()
    const resortName = landing.getByRole('contentinfo').locator('p').first()
    const official = await resortName.textContent()
    const changed = 'Angeland Online %s ' + Date.now()
    const save = editor.getByRole('button', { name: 'Save Changes' })
    await input.fill('   ')
    await save.click()
    await expect(editor.getByRole('alert').filter({ hasText: 'Enter a website name' })).toBeVisible()
    await input.fill(changed)
    await save.click()
    try {
      await expect(editor.getByRole('status').filter({ hasText: 'Website name published.' })).toBeVisible()
      for (const [page, locator] of [
        [workspace, workspace.locator('.admin-brand-text strong').first()],
        [portal, portal.locator('.customer-brand strong:visible').first()],
        [landing, landing.getByRole('link', { name: changed + ', back to top' }).locator('strong')],
        [signIn, signIn.getByRole('link', { name: changed + ', back to the public site' }).locator('strong')],
        [signUp, signUp.getByRole('link', { name: changed + ', back to the public site' }).locator('strong')],
      ] as const) {
        await page.bringToFront()
        await expect(locator).toHaveText(changed, { timeout: 15_000 })
        await expect.poll(() => page.title()).toContain(changed)
      }
      await expect(landing.getByRole('contentinfo')).toContainText(changed)
      await expect.poll(() => resortName.textContent()).toBe(official)
      await expect(landing.locator('meta[name="application-name"]')).toHaveAttribute('content', changed)
      await expect(landing).toHaveTitle(changed + ' — Angeland Kareta Falls Nature Park')
      await editor.reload()
      await expect(input).toHaveValue(changed)
    } finally {
      await input.fill(original)
      if (await save.isEnabled()) {
        await save.click()
        await expect(editor.getByRole('status').filter({ hasText: 'Website name published.' })).toBeVisible()
      }
    }
  } finally {
    await Promise.all([admin.close(), customer.close(), visitor.close()])
  }
})

test('admins publish website content and manage photos while public pages stay open', async ({ browser, baseURL }, info) => {
  test.skip(!adminState || process.env.RESPONSIVE_WEBSITE_WRITES !== '1', 'Run Website writes on an isolated test database.')
  test.setTimeout(100_000)
  const context = await browser.newContext({ baseURL, storageState: adminState, viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce' })
  const publicContext = await browser.newContext({ baseURL, reducedMotion: 'reduce' })
  try {
    const page = await context.newPage()
    const home = await publicContext.newPage()
    await home.goto('/')
    await expect(home.getByRole('heading', { level: 1 })).toHaveText('Spend a day by Kareta Falls.')
    const timeOrigin = await home.evaluate(() => performance.timeOrigin)
    await page.goto('/admin/website?tab=landing')
    const tabList = page.getByRole('tablist', { name: 'Website sections' })
    const tab = (name: string) => tabList.getByRole('tab', { name, exact: true })
    const title = page.getByLabel('Hero headline')
    await expect(page.getByRole('button', { name: 'Save Changes' })).toBeDisabled()
    await title.fill('Unpublished wording')
    await expect(page.getByLabel('Website preview')).toContainText('Unpublished wording')
    await expect(home.getByRole('heading', { level: 1 })).toHaveText('Spend a day by Kareta Falls.')
    await tab('Explore the Park').click()
    const discard = page.getByRole('alertdialog', { name: 'Discard unsaved changes?' })
    await discard.getByRole('button', { name: 'Keep editing' }).click()
    await expect(title).toHaveValue('Unpublished wording')
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(title).toHaveValue('Spend a day by Kareta Falls.')
    await title.fill('A new day at Angeland')
    await page.getByLabel('Hero introduction').fill('Come explore the park, trails, and water.')
    await page.getByRole('button', { name: 'Save Changes' }).click()
    await expect(page.getByText('Website changes published.')).toBeVisible()
    await home.bringToFront()
    await expect(home.getByRole('heading', { level: 1 })).toHaveText('A new day at Angeland', { timeout: 10000 })
    expect(await home.evaluate(() => performance.timeOrigin)).toBe(timeOrigin)
    await page.reload()
    await expect(title).toHaveValue('A new day at Angeland')

    const hero = page.getByRole('region', { name: 'Hero photograph' })
    const heroSize = await saveNewPhoto(hero, page, true, 'New hero photograph')
    await home.bringToFront()
    const heroImage = home.getByRole('img', { name: 'New hero photograph' })
    await expect(heroImage).toHaveCSS('object-fit', 'cover')
    await expect(heroImage).toHaveAttribute('fetchpriority', 'high')
    const originalHero = await heroImage.evaluate(async (image: HTMLImageElement) => {
      await image.decode()
      const selected = new URL(image.currentSrc)
      return { optimizer: selected.pathname, source: selected.searchParams.get('url'),
        ratio: image.naturalWidth / image.naturalHeight }
    })
    expect(originalHero.optimizer).toBe('/_next/image')
    expect(originalHero.source).toMatch(uploaded)
    expect(originalHero.ratio).toBeCloseTo(heroSize[0] / heroSize[1], 2)
    const heroUrl = originalHero.source!
    const optimizedHeroUrl = (await heroImage.getAttribute('src'))!
    const publishedPreview = page.getByLabel('Website preview', { exact: true })
    const publishedHero = publishedPreview.getByRole('img', { name: 'New hero photograph' })
    await expect(publishedHero).toHaveCSS('object-fit', 'cover')
    await page.reload()
    await expect(publishedPreview).toContainText('Published preview')
    await expect(publishedHero).toHaveAttribute('src', heroUrl)
    await expect(publishedHero).toHaveCSS('object-fit', 'cover')
    await hero.getByRole('button', { name: 'Replace photo', exact: true }).click()
    const invalid = page.getByRole('dialog', { name: 'Replace photo' })
    await invalid.getByLabel('Photo file', { exact: true }).setInputFiles({ name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from('invalid image') })
    await expect(invalid.getByRole('alert')).toContainText('could not be opened')
    await expect(invalid.getByRole('button', { name: 'Replace Photo' })).toBeDisabled()
    await invalid.getByRole('button', { name: 'Cancel' }).click()
    await page.getByRole('alertdialog', { name: 'Discard photo edits?' }).getByRole('button', { name: 'Discard edits' }).click()
    await expect(heroImage).toHaveAttribute('src', optimizedHeroUrl)
    expect((await home.request.get(heroUrl)).ok()).toBe(true)
    await hero.getByRole('button', { name: 'More photo actions' }).click()
    await page.getByRole('menuitem', { name: 'Adjust crop' }).click()
    const crop = page.getByRole('dialog', { name: 'Adjust crop' })
    await expect(crop.getByRole('img', { name: 'Final crop preview' })).toBeVisible()
    await crop.getByRole('button', { name: 'Resize right edge' }).press('Shift+ArrowLeft')
    await crop.getByRole('button', { name: 'Save Crop' }).click()
    await expect(hero.getByText('Crop saved.', { exact: true })).toBeVisible()
    await home.bringToFront()
    await expect(heroImage).not.toHaveAttribute('src', optimizedHeroUrl)
    await expect.poll(() => heroImage.evaluate(async (image: HTMLImageElement) => {
      await image.decode()
      return new URL(image.currentSrc).searchParams.get('url')
    })).not.toBe(heroUrl)

    await tab('Explore the Park').click()
    const gallery = page.getByRole('region', { name: 'Park photographs' })
    await saveNewPhoto(gallery, page, false)
    await expect(gallery.locator('article')).toHaveCount(4)
    await gallery.getByRole('button', { name: 'Edit description' }).last().click()
    const description = page.getByRole('dialog', { name: 'Edit description' })
    await expect(description.getByLabel(/Photo description/)).toHaveValue('')
    await description.getByLabel(/Photo description/).fill('Photo from the trail')
    await description.getByRole('button', { name: 'Save Description' }).click()
    await expect(gallery.getByText('Description saved.', { exact: true })).toBeVisible()
    const source = gallery.getByRole('button', { name: 'Reorder Photo from the trail' })
    const target = gallery.locator('article').first()
    await source.scrollIntoViewIfNeeded()
    const from = (await source.boundingBox())!
    const to = (await target.boundingBox())!
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(to.x + to.width / 2, to.y + 50, { steps: 14 })
    await page.mouse.up()
    await expect(gallery.locator('article').first()).toContainText('Photo from the trail')
    await expect(gallery.getByText('Saved', { exact: true })).toBeVisible()
    await home.bringToFront()
    await expect(home.locator('[data-website-gallery] figure').first()).toContainText('Photo from the trail')
    await expect(home.locator('[data-website-gallery]').getByRole('img', { name: 'Photo from the trail' })).toHaveCSS('object-fit', 'cover')
    await page.reload()
    await expect(gallery.locator('article').first()).toContainText('Photo from the trail')
    const publishedGalleryPhoto = publishedPreview.getByRole('img', { name: 'Photo from the trail' })
    await expect(publishedGalleryPhoto).toHaveCSS('object-fit', 'cover')
    await gallery.locator('article').first().getByRole('button', { name: 'More photo actions' }).click()
    await page.getByRole('menuitem', { name: 'Move later' }).click()
    await expect(gallery.locator('article').nth(1)).toContainText('Photo from the trail')
    await expect(gallery.getByText('Saved', { exact: true })).toBeVisible()
    await gallery.locator('article').nth(1).getByRole('button', { name: 'More photo actions' }).click()
    await page.getByRole('menuitem', { name: 'Remove photo' }).click()
    await page.getByRole('alertdialog', { name: 'Remove this photo?' }).getByRole('button', { name: 'Remove Photo' }).click()
    await expect(gallery.locator('article')).toHaveCount(3)

    await tab('Location & Map').click()
    await saveNewPhoto(page.getByRole('region', { name: 'Pook Agos' }), page, true, 'Updated Agos map')
    await home.bringToFront()
    const publicMap = home.getByRole('img', { name: 'Updated Agos map' })
    await expect(publicMap).toHaveAttribute('src', uploaded)
    await page.reload()
    const publishedMap = publishedPreview.getByRole('img', { name: 'Updated Agos map' })
    await expect(publishedMap).toHaveAttribute('src', (await publicMap.getAttribute('src'))!)
    const mapGeometry = await publishedMap.evaluate(async (image: HTMLImageElement) => {
      await image.decode()
      const frame = image.parentElement!.getBoundingClientRect()
      const bounds = image.getBoundingClientRect()
      return { sideGap: frame.width - bounds.width, heightGap: frame.height - bounds.height,
        ratioError: Math.abs(bounds.width / bounds.height - image.naturalWidth / image.naturalHeight) }
    })
    expect(Math.abs(mapGeometry.sideGap)).toBeLessThan(1)
    expect(Math.abs(mapGeometry.heightGap)).toBeLessThan(1)
    expect(mapGeometry.ratioError).toBeLessThan(.01)

    const signin = await publicContext.newPage()
    const signup = await publicContext.newPage()
    await Promise.all([signin.goto('/sign-in'), signup.goto('/sign-up')])
    await tab('Sign-in/Sign-Up').click()
    const slideshow = page.getByRole('region', { name: 'Account access slideshow' })
    await saveNewPhoto(slideshow, page, false, 'New slideshow photograph')
    for (const auth of [signin, signup]) {
      await auth.bringToFront()
      await auth.getByRole('button', { name: 'Show slide 4: New slideshow photograph' }).click()
      const slide = auth.getByRole('img', { name: 'New slideshow photograph' })
      await expect(slide).toHaveAttribute('src', uploaded)
      await expect(slide).toHaveCSS('object-fit', 'cover')
    }

    await tab('Branding').click()
    await saveNewPhoto(page.getByRole('region', { name: 'Resort logo' }), page, true, 'Updated resort logo')
    for (const target of [home, signin, signup, page]) {
      await target.bringToFront()
      await expect(target.locator('[data-slot=brand-logo] img').first()).toHaveAttribute('src', /\/api\/public\/website-photos\/.+\.png$/)
    }
    await page.screenshot({ path: info.outputPath('branding-published.png'), fullPage: true })
  } finally {
    await publicContext.close()
    await context.close()
  }
})

test('website gallery thumbnails fill consistent frames and open complete saved images', async ({ browser, baseURL }, info) => {
  test.skip(!adminState || process.env.RESPONSIVE_WEBSITE_WRITES !== '1', 'Run gallery writes on an isolated test database.')
  test.setTimeout(80_000)
  const page = await browser.newPage({ baseURL, storageState: adminState })
  await page.goto('/admin/website?tab=gallery')
  const gallery = page.getByRole('region', { name: 'Park photographs' })
  const caption = 'Gallery sizing ' + Date.now()
  const shapes = [[480, 480], [640, 480], [640, 360], [320, 640]]
  for (const [width, height] of shapes) {
    const png = await page.evaluate(([w, h]) => {
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const context = canvas.getContext('2d')!
      context.fillStyle = '#356d50'
      context.fillRect(0, 0, w, h)
      context.fillStyle = '#e3ba6b'
      context.fillRect(w / 4, h / 4, w / 2, h / 2)
      return canvas.toDataURL('image/png').split(',')[1]
    }, [width, height])
    const name = `${caption} ${width} by ${height}`
    await saveNewPhoto(gallery, page, false, name, { name: 'gallery-sizing.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
    const image = gallery.getByRole('img', { name, exact: true })
    await expect(image).toHaveCSS('object-fit', 'cover')
    await image.scrollIntoViewIfNeeded()
    expect(await image.evaluate(async (element: HTMLImageElement) => {
      await element.decode()
      return [element.naturalWidth, element.naturalHeight]
    })).toEqual([width, height])
  }

  const images = gallery.getByRole('img', { name: new RegExp(caption) })
  await expect(images).toHaveCount(4)
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    await expectPageFits(page, 'Website photo gallery')
    const frames = await images.evaluateAll(photos => photos.map(photo => {
      const { width, height } = photo.getBoundingClientRect()
      return { width, height }
    }))
    for (const frame of frames) {
      expect(frame.width / frame.height).toBeCloseTo(16 / 9, 2)
      expect(frame.width).toBeCloseTo(frames[0].width, 0)
      expect(frame.height).toBeCloseTo(frames[0].height, 0)
    }
  }

  const portraitName = caption + ' 320 by 640'
  const portrait = gallery.getByRole('img', { name: portraitName, exact: true })
  const savedUrl = await portrait.getAttribute('src')
  const card = gallery.getByRole('article').filter({ has: page.getByRole('img', { name: portraitName, exact: true }) })
  const actions = card.getByRole('button', { name: 'More photo actions' })
  for (const width of [320, 820, 1440]) {
    await page.setViewportSize({ width, height: 760 })
    await actions.click()
    await page.getByRole('menuitem', { name: 'View photo' }).click()
    const dialog = page.getByRole('dialog', { name: 'Photo preview' })
    const preview = dialog.getByRole('img', { name: portraitName })
    await expect(preview).toHaveCSS('object-fit', 'contain')
    await expect(preview).toHaveAttribute('src', savedUrl!)
    await expectInsideViewport(dialog)
    await expectInsideViewport(dialog.getByRole('button', { name: 'Close', exact: true }))
    if (width === 820) await dialog.screenshot({ path: info.outputPath('portrait-preview.png') })
    await page.keyboard.press('Escape')
    await expect(actions).toBeFocused()
  }
  await page.close()
})

test('website administration routes require an administrator session', async ({ page, baseURL }) => {
  await page.goto('/admin/website')
  await expect(page).toHaveURL(/\/sign-in/)
  const response = await page.request.post('/api/admin/website/photos/landing', {
    headers: { Origin: baseURL! }, multipart: { operation: 'remove', target: '1', revision: 'a'.repeat(64) }, maxRedirects: 0,
  })
  expect([303, 307]).toContain(response.status())
  expect(response.headers().location).toContain('/sign-in')
})
