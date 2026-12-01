import { expect, test, type Page } from '@playwright/test'
import { expectInsideViewport, expectPageFits } from './viewport'

const viewports = [
  { width: 1920, height: 1080 }, { width: 1366, height: 768 },
  { width: 1024, height: 768 }, { width: 820, height: 1180 },
  { width: 768, height: 1024 }, { width: 767, height: 1024 },
  { width: 390, height: 844 }, { width: 320, height: 568 },
] as const

const roles = [
  { name: 'Customer', route: '/customer', state: process.env.RESPONSIVE_CUSTOMER_STATE, logoutState: process.env.RESPONSIVE_CUSTOMER_LOGOUT_STATE },
  { name: 'Admin', route: '/admin', state: process.env.RESPONSIVE_ADMIN_STATE, logoutState: process.env.RESPONSIVE_ADMIN_LOGOUT_STATE },
] as const

async function openLogout(page: Page, source: 'account' | 'sidebar' | 'drawer') {
  if (source === 'drawer') {
    const nav = page.getByRole('button', { name: 'Open navigation' })
    await nav.click()
    await page.getByRole('dialog', { name: 'Administrator navigation' }).getByRole('button', { name: 'Logout' }).click()
    return nav
  }
  if (source === 'account') {
    const avatar = page.getByRole('button', { name: 'Account menu' })
    await avatar.click()
    const menu = page.getByRole('menu').or(page.getByRole('dialog', { name: 'Account menu' }))
    await menu.getByText('Logout', { exact: true }).click()
    return avatar
  }
  const button = page.getByRole('button', { name: 'Logout', exact: true })
  await button.click()
  return button
}

for (const role of roles) {
  test.describe(role.name, () => {
    test.use({ storageState: role.state })

    for (const viewport of viewports) {
      test.describe(`${viewport.width} × ${viewport.height}`, () => {
        test.use({
          viewport, isMobile: viewport.width < 768, hasTouch: viewport.width < 1280,
          reducedMotion: viewport.width === 320 ? 'reduce' : 'no-preference',
        })

        test('logout fits and Cancel and Escape preserve the session', async ({ page }, info) => {
          test.skip(!role.state, 'Configure an authenticated responsive test session.')
          await page.goto(role.route)
          const source = role.name === 'Admin' && viewport.width < 768 ? 'drawer'
            : viewport.width === 1366 || (role.name === 'Customer' && viewport.width < 1024) ? 'account' : 'sidebar'
          const trigger = await openLogout(page, source)
          const dialog = page.getByRole('alertdialog', { name: 'Log out?' })
          const cancel = dialog.getByRole('button', { name: 'Cancel' })
          const confirm = dialog.getByRole('button', { name: 'Log out', exact: true })
          await expect(cancel).toBeFocused()
          await expect(dialog.getByText('Are you sure you want to log out of your account?')).toBeVisible()
          await expectInsideViewport(dialog)
          await expect(dialog).toHaveCSS('border-radius', '16px')
          for (const button of [cancel, confirm]) {
            const bounds = (await button.boundingBox())!
            expect(bounds.width).toBeGreaterThanOrEqual(44)
            expect(bounds.height).toBeGreaterThanOrEqual(44)
          }
          if (viewport.width < 640) {
            const limit = role.name === 'Customer'
              ? (await page.locator('.customer-bottom-spotlight .customer-bottom-icon').boundingBox())!.y : viewport.height
            await expect.poll(async () => {
              const bounds = (await dialog.boundingBox())!
              const gap = limit - bounds.y - bounds.height
              return gap >= 8 && gap <= 24
            }).toBe(true)
          } else {
            await expect.poll(async () => {
              const bounds = (await dialog.boundingBox())!
              return bounds.y + bounds.height / 2
            }).toBeCloseTo(viewport.height / 2, 0)
          }
          await expectPageFits(page, role.name + ' logout')
          if ([390, 768, 1920].includes(viewport.width)) {
            await page.screenshot({ path: info.outputPath('logout.png'), animations: 'disabled' })
          }
          await cancel.click()
          await expect(dialog).toHaveCount(0)
          await expect(trigger).toBeFocused()
          await openLogout(page, source)
          await expect(cancel).toBeFocused()
          await page.keyboard.press('Escape')
          await expect(dialog).toHaveCount(0)
          await expect(trigger).toBeFocused()
          await page.reload()
          await expect(page).toHaveURL(new RegExp(role.route + '$'))
        })
      })
    }
  })

  test.describe(role.name + ' disposable session', () => {
    test.use({ storageState: role.logoutState, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

    test('confirm sends one request and revokes the session', async ({ page }) => {
      test.skip(!role.logoutState, 'Configure a disposable logout session separate from other responsive tests.')
      await page.goto(role.route)
      await openLogout(page, role.name === 'Admin' ? 'drawer' : 'account')
      const confirm = page.getByRole('alertdialog', { name: 'Log out?' }).getByRole('button', { name: 'Log out', exact: true })
      let submissions = 0
      page.on('request', request => {
        if (request.method() === 'POST' && new URL(request.url()).pathname === role.route) submissions++
      })
      await expect(confirm).toBeEnabled()
      await confirm.evaluate(button => {
        if (!(button instanceof HTMLButtonElement)) throw new Error('Expected a logout button.')
        button.click()
        button.click()
      })
      await expect(page).toHaveURL(/\/sign-in$/)
      expect(submissions).toBe(1)
      if (role.name === 'Customer') {
        const slideshow = page.getByRole('region', { name: 'Angeland resort photo slideshow' })
        const slide = slideshow.locator('[data-active="true"]').getByRole('img')
        await expect(slide).toBeVisible()
        await expect(slide).toHaveCSS('object-fit', 'cover')
      }
      await page.goto(role.route)
      await expect(page).toHaveURL(/\/sign-in$/)
    })
  })
}

test.describe('Customer viewport changes', () => {
  test.use({ storageState: roles[0].state })

  test('logout restores focus after switching to the tablet header', async ({ page }) => {
    test.skip(!roles[0].state, 'Configure an authenticated Customer test session.')
    await page.setViewportSize({ width: 1366, height: 768 })
    await page.goto('/customer')
    await openLogout(page, 'sidebar')
    await page.setViewportSize({ width: 768, height: 1024 })
    const dialog = page.getByRole('alertdialog', { name: 'Log out?' })
    await expectInsideViewport(dialog)
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(page.getByRole('button', { name: 'Account menu' })).toBeFocused()
  })
})
