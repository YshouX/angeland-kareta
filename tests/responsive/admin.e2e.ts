import { expect, test } from '@playwright/test'
import { expectInsideViewport, expectPageFits, viewports } from './viewport'

const adminState = process.env.RESPONSIVE_ADMIN_STATE
const portalGreen = 'rgb(13, 64, 42)'
test.skip(!adminState, 'Set RESPONSIVE_ADMIN_STATE for an isolated administrator session.')
test.use({ storageState: adminState })

for (const viewport of viewports) {
  test.describe(`${viewport.width}px`, () => {
    test.use({ viewport, isMobile: viewport.width < 768, hasTouch: viewport.width < 1280 })

    test('admin dashboard, review pages, and settings fit', async ({ page }, info) => {
      await page.goto('/admin')
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Hi, \S+/)
      await expect(page.locator('#admin-page-title')).toHaveCSS('color', portalGreen)
      await expect(page.getByText('Recent Reservations', { exact: true }).first()).toBeVisible()
      await expectPageFits(page, 'admin dashboard')
      if (viewport.width < 768) {
        await page.getByRole('button', { name: 'Open navigation' }).click()
        const drawer = page.getByRole('dialog', { name: 'Administrator navigation' })
        await expectInsideViewport(drawer)
        await expect(drawer).toHaveCSS('background-color', portalGreen)
        await page.keyboard.press('Escape')
      } else {
        await expect(page.locator('.admin-shell > .admin-sidebar')).toHaveCSS('background-color', portalGreen)
      }
      await page.goto('/admin/account')
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Account Settings')
      await expectPageFits(page, 'admin account')
      await page.goto('/admin/payment-reviews')
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Payments')
      await expect(page.getByRole('heading', { name: 'Transactions', exact: true })).toBeVisible()
      await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('color', portalGreen)
      await expectPageFits(page, 'admin payment review')
      await page.goto('/admin/reservation-requests')
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Reservations')
      await expectPageFits(page, 'admin reservation review')
      if (viewport.width < 768) await page.getByRole('button', { name: 'Open navigation' }).click()
      const settings = page.getByRole('link', { name: 'Settings', exact: true })
      await settings.click()
      await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible()
      if (viewport.width < 768) await page.getByRole('button', { name: 'Open navigation' }).click()
      await expect(settings).toHaveAttribute('aria-current', 'page')
      if (viewport.width < 768) await page.keyboard.press('Escape')
      await expect(page.getByLabel('Resort name')).not.toHaveValue('')
      await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled()
      const settingsSection = page.getByRole('region', { name: 'Settings' })
      const timeOrigin = await page.evaluate(() => performance.timeOrigin)
      for (const name of ['General', 'Reservations', 'Payments', 'Account & Security']) {
        await settingsSection.getByRole('tab', { name, exact: true }).click()
        await expect(settingsSection.getByRole('tab', { name, exact: true })).toHaveAttribute('aria-selected', 'true')
        await expectPageFits(page, `admin settings ${name}`)
        const headerRight = (await page.locator('.admin-header').boundingBox())!
        const panel = (await settingsSection.locator('[role=tabpanel]:visible .admin-card').boundingBox())!
        const tabList = (await settingsSection.getByRole('tablist').boundingBox())!
        expect(Math.abs(headerRight.x + headerRight.width - panel.x - panel.width)).toBeLessThan(2)
        expect(Math.abs(panel.x + panel.width - tabList.x - tabList.width)).toBeLessThan(2)
      }
      expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin)
      await settingsSection.getByRole('tab', { name: 'General' }).click()
      if ([390, 820, 1440].includes(viewport.width)) {
        await page.screenshot({ path: info.outputPath('settings.png'), fullPage: true })
      }
    })
  })
}

test('settings validate, confirm, persist and publish', async ({ page }) => {
  test.skip(process.env.RESPONSIVE_SETTINGS_WRITES !== '1', 'Enable settings writes only on an isolated test database.')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/admin/settings')
  const fields = ['Resort name', 'Resort description', 'Contact address', 'Contact phone', 'Contact email']
  const original = await Promise.all(fields.map(label => page.getByLabel(label).inputValue()))
  const reservationsTab = page.getByRole('tab', { name: 'Reservations' })
  await reservationsTab.click()
  const policy = page.getByLabel('Public booking policy')
  const originalPolicy = await policy.inputValue()
  await page.getByRole('tab', { name: 'General' }).click()
  const next = ['Test Resort Settings', 'Test public description', 'Test address, Doña', '+639123456789', 'settings@example.test']
  const nextPolicy = 'Test public booking policy'
  const save = page.getByRole('button', { name: 'Save changes' })
  const dialog = page.getByRole('alertdialog')
  const publish = dialog.getByRole('button', { name: 'Publish changes' })
  const fill = async (values: string[]) => {
    for (const [index, label] of fields.entries()) await page.getByLabel(label).fill(values[index])
  }
  const confirm = async () => {
    await save.click()
    await expectInsideViewport(dialog)
    await publish.click()
  }
  await page.getByLabel('Contact phone').fill('invalid')
  await confirm()
  await expect(page.getByText('Enter a phone number with 7 to 15 digits.')).toBeVisible()
  await expect(page.getByLabel('Contact phone')).toHaveValue('invalid')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByLabel('Contact phone')).toHaveValue(original[3])
  await fill(next)
  await save.click()
  await dialog.getByRole('button', { name: 'Keep editing' }).click()
  await expect(save).toBeFocused()
  await expect(page.getByLabel('Resort name')).toHaveValue(next[0])
  const stale = await page.context().newPage()
  await stale.goto('/admin/settings')
  try {
    await confirm()
    await expect(page.getByRole('status')).toHaveText('Settings saved.')
    await page.reload()
    for (const [index, label] of fields.entries()) await expect(page.getByLabel(label)).toHaveValue(next[index])
    await expect(save).toBeDisabled()
    await stale.getByLabel('Resort name').fill('Stale editor change')
    await stale.getByRole('button', { name: 'Save changes' }).click()
    await stale.getByRole('button', { name: 'Publish changes' }).click()
    await expect(stale.getByRole('alert').filter({ hasText: 'Settings changed in another session.' })).toBeVisible()
    await reservationsTab.click()
    await expect(policy).toHaveValue(originalPolicy)
    await policy.fill(nextPolicy)
    await confirm()
    await expect(page.getByRole('status')).toHaveText('Settings saved.')
    await page.reload()
    await expect(reservationsTab).toHaveAttribute('aria-selected', 'true')
    await expect(policy).toHaveValue(nextPolicy)
    await page.goto('/')
    const footer = page.locator('footer').filter({ hasText: 'Stay in touch' })
    await expect(footer).toContainText(next[0])
    await expect(footer).toContainText(next[1])
    await expect(footer).toContainText(next[2])
    await expect(footer.getByRole('link', { name: `Call or text ${next[3]}` })).toHaveAttribute('href', 'tel:' + next[3])
    await expect(page.getByRole('link', { name: next[4] })).toHaveAttribute('href', 'mailto:' + next[4])
    await expect(page.getByText(nextPolicy, { exact: true })).toBeVisible()
    await expectPageFits(page, 'published resort settings')
  } finally {
    await stale.close()
    await page.goto('/admin/settings')
    await fill(original)
    if (await save.isEnabled()) {
      await confirm()
      await expect(page.getByRole('status')).toHaveText('Settings saved.')
    }
    await reservationsTab.click()
    await policy.fill(originalPolicy)
    if (await save.isEnabled()) {
      await confirm()
      await expect(page.getByRole('status')).toHaveText('Settings saved.')
    }
  }
})

test('settings protect unsaved changes and respond to the sidebar width', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto('/admin/settings')
  const general = page.getByRole('tab', { name: 'General' })
  const reservations = page.getByRole('tab', { name: 'Reservations' })
  const name = page.getByLabel('Resort name')
  const original = await name.inputValue()
  const panel = page.locator('[role=tabpanel]:visible .admin-card')
  const width = (await panel.boundingBox())!.width
  await page.getByRole('button', { name: 'Collapse sidebar' }).click()
  await expect.poll(async () => (await panel.boundingBox())!.width).toBeGreaterThan(width + 100)
  await page.getByRole('button', { name: 'Expand sidebar' }).click()
  await expect.poll(async () => (await panel.boundingBox())!.width).toBeCloseTo(width, 0)
  await name.fill('Unpublished draft')
  await general.focus()
  await page.keyboard.press('ArrowRight')
  await expect(reservations).toBeFocused()
  await page.keyboard.press('Enter')
  const confirmation = page.getByRole('alertdialog', { name: 'Discard unsaved changes?' })
  await expect(confirmation).toBeVisible()
  await confirmation.getByRole('button', { name: 'Keep editing' }).click()
  await expect(reservations).toBeFocused()
  await expect(general).toHaveAttribute('aria-selected', 'true')
  await expect(name).toHaveValue('Unpublished draft')
  await expect(page.getByRole('button', { name: 'Save changes' })).toBeEnabled()
  await reservations.click()
  await confirmation.getByRole('button', { name: 'Discard changes' }).click()
  await expect(reservations).toHaveAttribute('aria-selected', 'true')
  await general.click()
  await expect(name).toHaveValue(original)
  await name.fill('Unpublished draft')
  const sidebar = page.getByRole('navigation', { name: 'Administrator navigation' })
  await sidebar.getByRole('link', { name: 'Payments', exact: true }).click()
  await expect(confirmation).toBeVisible()
  await confirmation.getByRole('button', { name: 'Keep editing' }).click()
  await expect(name).toHaveValue('Unpublished draft')
  const browserPrompt = page.waitForEvent('dialog', { timeout: 5000 }).then(async dialog => {
    expect(dialog.type()).toBe('beforeunload')
    await dialog.dismiss()
  })
  await page.evaluate(() => setTimeout(() => window.location.reload(), 0))
  await browserPrompt
  await expect(name).toHaveValue('Unpublished draft')
  await sidebar.getByRole('link', { name: 'Payments', exact: true }).click()
  await confirmation.getByRole('button', { name: 'Discard changes' }).click()
  await expect(page).toHaveURL(/\/admin\/payment-reviews$/)
})

test('reservation filters apply in place and keep the newest selection', async ({ page }, info) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/admin/reservation-requests')
  const review = page.getByRole('group', { name: 'Review status' })
  const types = page.getByRole('group', { name: 'Request type' })
  const search = page.getByRole('searchbox', { name: 'Search requests' })
  const shell = page.locator('.admin-shell')
  await expect(review.getByRole('button', { name: 'All', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Collapse sidebar' }).click()
  const timeOrigin = await page.evaluate(() => performance.timeOrigin)
  await expect(shell).toHaveAttribute('data-collapsed', 'true')

  const hold = Promise.withResolvers<void>()
  const started = Promise.withResolvers<void>()
  await page.route(url => url.pathname === '/admin/reservation-requests' && url.searchParams.get('status') === 'pending', async route => {
    started.resolve()
    await hold.promise
    await route.continue().catch(() => {})
  })
  try {
    await review.getByRole('button', { name: 'Pending Review' }).click()
    await started.promise
    await expect(page.getByText('Updating requests…')).toBeVisible()
    await review.getByRole('button', { name: 'Approved' }).click()
    await expect(page).toHaveURL(/status=approved/)
  } finally {
    hold.resolve()
  }
  await expect(review.getByRole('button', { name: 'Approved' })).toHaveAttribute('aria-pressed', 'true')
  await types.getByRole('button', { name: 'Extension' }).click()
  await expect(page).toHaveURL(/status=approved&type=extension/)
  await types.getByRole('button', { name: 'Extension' }).press('Space')
  await expect(page).toHaveURL(/status=approved$/)
  await expect(types.getByRole('button', { name: 'All Types' })).toHaveAttribute('aria-pressed', 'true')

  const sentSearches: string[] = []
  page.on('request', request => {
    const url = new URL(request.url())
    const query = url.pathname === '/admin/reservation-requests' && url.searchParams.get('q')
    if (query) sentSearches.push(query)
  })
  await search.fill('initial')
  await search.fill('no-matching-request-9876')
  await expect(page).toHaveURL(/q=no-matching-request-9876&status=approved/)
  await expect(page.getByText('No requests match the current filters.')).toBeVisible()
  await expect(search).toBeFocused()
  expect(sentSearches).not.toContain('initial')
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(page).toHaveURL(/status=approved$/)
  await page.getByRole('button', { name: 'Clear All' }).click()
  await expect(page).toHaveURL(/\/admin\/reservation-requests$/)
  await expect(search).toHaveValue('')
  await expect(shell).toHaveAttribute('data-collapsed', 'true')
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin)

  await review.getByRole('button', { name: 'Rejected' }).click()
  await expect(page).toHaveURL(/status=rejected$/)
  const pagination = page.getByRole('navigation', { name: 'Requests pagination' })
  if (await pagination.isVisible()) {
    const y = await page.evaluate(() => {
      window.scrollTo({ top: 96, behavior: 'instant' })
      return window.scrollY
    })
    const cancellation = types.getByRole('button', { name: 'Cancellation' })
    await cancellation.click()
    await expect(page).toHaveURL(/status=rejected&type=cancellation$/)
    expect(await page.evaluate(() => window.scrollY)).toBe(y)
    await pagination.getByRole('link', { name: 'Next' }).click()
    await expect(page).toHaveURL(/status=rejected&type=cancellation&page=2$/)
    await expect(pagination).toContainText('Page 2 of')
    await expect(cancellation).toHaveAttribute('aria-pressed', 'true')
  }
  await page.getByRole('button', { name: 'Clear All' }).click()
  await expect(page).toHaveURL(/\/admin\/reservation-requests$/)
  for (const viewport of [{ width: 320, height: 568 }, { width: 820, height: 1180 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport)
    await expectPageFits(page, 'reservation filters')
    await page.screenshot({ path: info.outputPath(`filters-${viewport.width}.png`) })
  }
})

test('a visitor cannot open admin settings', async ({ page }) => {
  await page.context().clearCookies()
  await page.goto('/admin/settings')
  await expect(page).toHaveURL(/\/sign-in(?:\?|$)/)
})

test('a settings save requires a current administrator session', async ({ page }) => {
  test.skip(process.env.RESPONSIVE_SETTINGS_WRITES !== '1', 'Enable settings writes only on an isolated test database.')
  await page.goto('/admin/settings')
  await page.getByLabel('Resort name').fill('Unauthorized settings change')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await page.context().clearCookies()
  await page.getByRole('button', { name: 'Publish changes' }).click()
  await expect(page).toHaveURL(/\/sign-in(?:\?|$)/)
})
