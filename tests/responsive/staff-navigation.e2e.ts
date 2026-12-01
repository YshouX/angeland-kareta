import { join } from 'node:path'
import { expect, test, type Locator } from '@playwright/test'
import { expectInsideViewport, expectPageFits, viewports } from './viewport'

const stateDirectory = process.env.RESPONSIVE_STAFF_NAV_STATE_DIR
const stateFor = (name: string) => stateDirectory ? join(stateDirectory, name + '.json') : undefined
const name = 'Staff navigation'
const configurations = [
  { state: 'dashboard', path: '/admin', links: ['Dashboard'], groups: [] },
  { state: 'operations', path: '/admin/reservations', links: ['Reservations', 'Payments'], groups: ['Operations'] },
  { state: 'resort', path: '/admin/facilities', links: ['Facilities'], groups: ['Resort'] },
  { state: 'mixed', path: '/admin/payment-reviews', links: ['Payments', 'Facilities'], groups: ['Operations', 'Resort'] },
  { state: 'all', path: '/admin', links: ['Dashboard', 'Reservations', 'Payments', 'Customers', 'Facilities'], groups: ['Operations', 'Resort'] },
  { state: 'none', path: '/admin/staff-home', links: [], groups: [] },
  { state: 'admin', path: '/admin', links: ['Dashboard', 'Reservations', 'Payments', 'Customers', 'Facilities', 'Website',
    'Analytics & Reports', 'Staff Management', 'Audit Log', 'Settings'], groups: ['Operations', 'Resort', 'Insights', 'Administration'] },
]

async function expectNavigation(menu: Locator, links: string[], groups: string[]) {
  await expect(menu.getByRole('link')).toHaveCount(links.length)
  for (const [index, label] of links.entries()) {
    await expect(menu.getByRole('link').nth(index)).toHaveAccessibleName(label)
  }
  const sections = menu.getByRole('region')
  await expect(sections).toHaveCount(groups.length)
  for (const [index, group] of groups.entries()) {
    const section = sections.nth(index)
    const divider = index > 0 || links[0] === 'Dashboard'
    await expect(section).toHaveAccessibleName(group)
    await expect(section).toHaveCSS('border-top-width', divider ? '1px' : '0px')
    await expect(section).toHaveCSS('margin-top', divider ? '16px' : '0px')
    await expect(section).toHaveCSS('padding-top', divider ? '10px' : '0px')
  }
}

for (const { state, path, links, groups } of configurations) {
  test.describe(state, () => {
    test.use({ viewport: { width: 1440, height: 900 }, storageState: stateFor(state) })
    test('sidebar follows assigned module access', async ({ page }) => {
      test.skip(!stateDirectory, 'Provide disposable sidebar fixture sessions.')
      await page.goto(path)
      const menu = page.getByRole('navigation', { name: state === 'admin' ? 'Administrator navigation' : name })
      if (links.length) {
        await expectNavigation(menu, links, groups)
        await expect(menu.getByRole('link', { name: links[0], exact: true }))
          .toHaveAttribute('aria-current', 'page')
      } else {
        await expect(menu).toHaveCount(0)
        await expect(page.getByRole('heading', { name: 'No modules assigned' })).toBeVisible()
        await expect(page.getByText('An Administrator can assign modules to your role.')).toBeVisible()
      }
      await expect(page.getByRole('button', { name: 'Logout' })).toBeVisible()

      if (state === 'operations') {
        await page.goto('/admin')
        await expect(page).toHaveURL(/\/admin\/staff-home\?denied=1$/)
      }
      if (state === 'resort') {
        await page.goto('/admin/website')
        await expect(page).toHaveURL(/\/sign-in/)
      }
    })
  })
}

for (const viewport of viewports) {
  test.describe(`${viewport.width}px`, () => {
    test.use({ viewport, storageState: stateFor('operations'), isMobile: viewport.width < 768, hasTouch: viewport.width < 1280 })
    test('first visible Operations group fits without a divider', async ({ page }, info) => {
      test.skip(!stateDirectory, 'Provide the disposable Operations fixture session.')
      await page.goto('/admin/reservations')
      const drawerTrigger = page.getByRole('button', { name: 'Open navigation' })
      const mobile = viewport.width < 768
      if (mobile) {
        await drawerTrigger.click()
        await expectInsideViewport(page.getByRole('dialog', { name }))
      }
      const menu = page.getByRole('navigation', { name })
      await expectNavigation(menu, ['Reservations', 'Payments'], ['Operations'])
      await expect(menu.getByRole('link', { name: 'Reservations' })).toHaveAttribute('aria-current', 'page')
      await expectInsideViewport(page.getByRole('button', { name: 'Logout' }))
      await expectPageFits(page, 'Staff Operations')
      if ([320, 820, 1440].includes(viewport.width)) await page.screenshot({ path: info.outputPath('staff-navigation.png') })

      if (viewport.width === 1440) {
        await page.getByRole('button', { name: 'Collapse sidebar' }).click()
        await expectNavigation(menu, ['Reservations', 'Payments'], ['Operations'])
        await expect(menu.getByRole('heading', { name: 'Operations' })).toBeHidden()
        await page.getByRole('button', { name: 'Expand sidebar' }).click()
        await expect(menu.getByRole('heading', { name: 'Operations' })).toBeVisible()
      }
      if (viewport.width === 820) {
        await expect(page.getByRole('link', { name: 'Staff workspace' })).toHaveAttribute('href', '/admin/reservations')
        await expect(menu.getByRole('heading', { name: 'Operations' })).toBeHidden()
      }
      if (viewport.width === 390) {
        await menu.getByRole('link', { name: 'Payments' }).click()
        await expect(page).toHaveURL(/\/admin\/payment-reviews$/)
        await expect(page.getByRole('dialog', { name })).toBeHidden()
        await drawerTrigger.click()
        await expect(menu.getByRole('link', { name: 'Payments' })).toHaveAttribute('aria-current', 'page')
      }
    })
  })
}
