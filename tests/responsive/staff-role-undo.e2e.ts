import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectInsideViewport, expectPageFits, viewports } from './viewport'

const folder = process.env.RESPONSIVE_ROLE_UNDO_FIXTURES
const roles = folder ? JSON.parse(readFileSync(join(folder, 'roles.json'), 'utf8')) as Record<string, { id: string; name: string }> : {}
const state = (name: string) => folder ? join(folder, name + '.json') : undefined
const list = '/admin/staff-management?tab=roles'
const updateTitle = 'Role updated successfully'
const staleMessage = 'This role has changed since that update. No changes were undone.'

test.use({ storageState: state('administrator'), viewport: { width: 1440, height: 900 } })
test.beforeEach(() => test.skip(!folder, 'Provide disposable role undo fixtures.'))

function records(dialog: Locator, module: string) {
  return dialog.getByRole('group', { name: module, exact: true }).getByRole('checkbox', { name: 'View records' })
}

async function openRole(page: Page, scenario: string) {
  await page.goto(list + '&edit=' + roles[scenario].id)
  const dialog = page.getByRole('dialog', { name: 'Edit role permissions' })
  await expect(dialog).toBeVisible()
  return dialog
}

async function saveRole(page: Page, dialog: Locator) {
  await dialog.getByRole('button', { name: 'Continue to review' }).click()
  await page.getByRole('dialog', { name: 'Save role permissions?' }).getByRole('button', { name: 'Save changes' }).click()
  const result = page.getByRole('dialog', { name: updateTitle })
  await expect(result).toBeVisible()
  return result
}

function measureOpening(page: Page) {
  return page.evaluate(() => new Promise<{ width: number; height: number }[]>(resolve => {
    const observer = new MutationObserver(() => {
      const panel = document.querySelector('.admin-role-outcome')
      if (!panel) return
      observer.disconnect()
      const frames: { width: number; height: number }[] = []
      const end = performance.now() + 250
      function measure() {
        const { width, height } = panel!.getBoundingClientRect()
        frames.push({ width, height })
        if (performance.now() < end) requestAnimationFrame(measure)
        else resolve(frames)
      }
      measure()
    })
    observer.observe(document.body, { childList: true, subtree: true, attributes: true })
  }))
}

test('undo restores the role, refreshes staff access, and records a single audited restoration', async ({ page, browser }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const session = await browser.newContext({ storageState: state('staff'), viewport: { width: 1440, height: 900 } })
  try {
    const staff = await session.newPage()
    await staff.goto('/admin/reservations')
    const payments = staff.getByRole('navigation', { name: 'Staff navigation' }).getByRole('link', { name: 'Payments' })
    await expect(payments).toHaveCount(0)
    const dialog = await openRole(page, 'restore')
    const original = roles.restore.name
    const renamed = original + ' revised'
    await dialog.getByLabel('Role name').fill(renamed)
    await dialog.getByLabel('Description (optional)').fill('Updated description')
    await records(dialog, 'Payments').check()
    const editorPanel = await dialog.elementHandle()
    const overlay = page.locator('[data-slot=dialog-overlay]')
    const originalOverlay = await overlay.elementHandle()
    const opening = measureOpening(page)
    const result = await saveRole(page, dialog)
    expect(await result.evaluate((panel, editor) => panel === editor, editorPanel)).toBe(false)
    expect(await overlay.evaluate((element, previous) => element === previous, originalOverlay)).toBe(true)
    await expect(result).toHaveCSS('animation-name', 'admin-role-outcome-in')
    await expect(result).toHaveCSS('animation-duration', '0.18s')
    const frames = await opening
    expect(frames.length).toBeGreaterThan(1)
    expect(frames.every(frame => frame.width === frames[0].width && frame.height === frames[0].height)).toBe(true)
    await expect(result.getByText(renamed)).toBeVisible()
    await expect(result.getByRole('button', { name: 'Close', exact: true })).toHaveCount(0)
    await expect(result.getByText("The role's permissions have been successfully updated.")).toHaveCount(0)
    const ring = result.getByRole('progressbar', { name: 'Undo time remaining' }).locator('circle').last()
    await expect(ring).toHaveAttribute('pathLength', '100')
    await expect(ring).toHaveAttribute('transform', 'rotate(-90 40 40)')
    await expect(ring).toHaveCSS('transition-property', 'stroke-dashoffset')
    const startOffset = Number(await ring.getAttribute('stroke-dashoffset'))
    expect(startOffset).toBeGreaterThan(-15)
    const mark = result.locator('header svg path')
    await expect(mark).toHaveCSS('animation-name', /draw/)
    const animation = await mark.evaluateHandle(node => node.getAnimations()[0])
    await expect(mark).toHaveCSS('stroke-dashoffset', '0px')
    await expect.poll(async () => Number(await ring.getAttribute('stroke-dashoffset'))).toBeLessThan(startOffset - 8)
    expect(await mark.evaluate((node, original) => node.getAnimations()[0] === original, animation)).toBe(true)
    await animation.dispose()
    const countdown = await result.evaluate(dialog => {
      const progress = dialog.querySelector('[role=progressbar]')
      return {
        offset: Number(progress?.querySelector('circle:last-child')?.getAttribute('stroke-dashoffset')),
        seconds: Number(progress?.getAttribute('aria-valuenow')),
        label: dialog.querySelector('[role=timer]')?.textContent,
      }
    })
    expect(countdown.label).toBe(`Undo available for ${countdown.seconds}s`)
    const ringSeconds = (100 + countdown.offset) / 10
    expect(ringSeconds).toBeGreaterThan(countdown.seconds - 1 - 0.001)
    expect(ringSeconds).toBeLessThanOrEqual(countdown.seconds + 0.001)
    await expect(result.getByRole('button', { name: 'Done' })).toBeFocused()
    await staff.bringToFront()
    await expect(payments).toBeVisible()
    await page.bringToFront()

    let undoRequest: { url: string; headers: Record<string, string>; data: Buffer } | undefined
    await page.route(/\/admin\/staff-management\?tab=roles&edit=/, async route => {
      const request = route.request()
      const data = request.postDataBuffer()
      if (request.method() === 'POST' && data) {
        const headers = await request.allHeaders()
        delete headers.cookie
        undoRequest = { url: request.url(), headers, data }
      }
      await route.continue()
    })
    await result.getByRole('button', { name: 'Undo Changes' }).click()
    const undone = page.getByRole('dialog', { name: 'Changes undone successfully.' })
    await expect(undone.getByText('The previous role permissions have been restored.')).toBeVisible()
    await expect(undone.getByText(original, { exact: true })).toBeVisible()
    expect(await undone.boundingBox()).toMatchObject(frames[0])
    expect(undoRequest).toBeDefined()
    const { url, headers, data } = undoRequest!
    const duplicate = await page.request.post(url, { headers, data })
    expect((await duplicate.text()).includes(staleMessage)).toBe(true)
    const other = await browser.newContext({ storageState: state('secondAdmin') })
    try {
      const wrongActor = await other.request.post(url, { headers, data })
      expect((await wrongActor.text()).includes('This role update is unavailable to undo.')).toBe(true)
    } finally {
      await other.close()
    }
    await expect(undone.getByRole('button', { name: 'Undo Changes' })).toHaveCount(0)
    await expect(undone.getByRole('progressbar')).toHaveCount(0)
    await staff.bringToFront()
    await expect(payments).toHaveCount(0)
    await page.bringToFront()
    await undone.getByRole('button', { name: 'Done' }).click()
    await expect(undone).toBeHidden()
    const restored = await openRole(page, 'restore')
    await expect(restored.getByLabel('Description (optional)')).toHaveValue('Original description')
    await expect(records(restored, 'Reservations')).toBeChecked()
    await expect(records(restored, 'Payments')).not.toBeChecked()

    await page.goto('/admin/audit-log?module=staff')
    const audit = page.getByRole('table', { name: 'System activity' })
    await expect(audit.getByText('Staff role permissions updated', { exact: true }).first()).toBeVisible()
    const restoredRow = audit.getByRole('row').filter({ hasText: 'Staff role permissions restored' }).first()
    await restoredRow.getByRole('link', { name: /View Details for AUD-/i }).click()
    const details = page.getByRole('dialog', { name: 'Activity details' })
    await expect(details.getByText('reservations.view, payments.view', { exact: true })).toBeVisible()
    await expect(details.getByText('reservations.view', { exact: true })).toBeVisible()
    await expect(details.getByText('Original description', { exact: true })).toBeVisible()
  } finally {
    await session.close()
  }
})

test('the countdown expires and the server rejects a late undo request', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const dialog = await openRole(page, 'expired')
  await records(dialog, 'Payments').check()
  const result = await saveRole(page, dialog)
  const bounds = await result.boundingBox()
  const done = result.getByRole('button', { name: 'Done' })
  const actionBounds = await done.boundingBox()
  await expect(result.getByRole('timer')).toHaveText(/Undo available for (9|10)s/)
  await expect(result.getByRole('button', { name: 'Done' })).toBeEnabled()
  await page.route(/\/admin\/staff-management\?tab=roles&edit=/, async route => {
    if (route.request().method() !== 'POST') return route.continue()
    await new Promise(resolve => setTimeout(resolve, 10_100))
    await route.continue()
  })
  await result.getByRole('button', { name: 'Undo Changes' }).click()
  await expect(result.getByRole('timer')).toHaveCount(0, { timeout: 12_000 })
  await expect(result.getByRole('status')).toHaveText('Undo window expired.')
  const progress = result.getByRole('progressbar')
  await expect(progress).toHaveAttribute('aria-valuenow', '0')
  await expect(progress.locator('circle').last()).toHaveAttribute('stroke-dashoffset', '-100')
  await expect(result.getByRole('alert')).toHaveText('The 10-second undo window has expired.', { timeout: 8_000 })
  expect(await result.boundingBox()).toEqual(bounds)
  expect(await done.boundingBox()).toEqual(actionBounds)
  await expect(result.getByRole('button', { name: 'Undo Changes' })).toBeDisabled()
  await expect(result.getByRole('button', { name: 'Done' })).toBeEnabled()
  await result.getByRole('button', { name: 'Done' }).click()
  await expect(result).toBeHidden()
  await expect(records(await openRole(page, 'expired'), 'Payments')).toBeChecked()
})

test('the original administrator cannot undo a subsequent edit by a different administrator', async ({ page, browser }) => {
  const session = await browser.newContext({ storageState: state('secondAdmin') })
  try {
    const other = await session.newPage()
    await other.goto(list)
    const dialog = await openRole(page, 'concurrent')
    await records(dialog, 'Payments').check()
    const first = await saveRole(page, dialog)
    const subsequent = await openRole(other, 'concurrent')
    await expect(records(subsequent, 'Payments')).toBeChecked()
    await records(subsequent, 'Facilities').check()
    await saveRole(other, subsequent)
    await first.getByRole('button', { name: 'Undo Changes' }).click()
    await expect(first.getByRole('alert')).toHaveText(staleMessage)
    const persisted = await openRole(other, 'concurrent')
    await expect(records(persisted, 'Facilities')).toBeChecked()
    await expect(records(persisted, 'Payments')).toBeChecked()
  } finally {
    await session.close()
  }
})

test('the success dialog fits mobile through desktop without motion when requested', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const dialog = await openRole(page, 'responsive')
  await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeVisible()
  await records(dialog, 'Facilities').check()
  const result = await saveRole(page, dialog)
  await expect(result).toHaveCSS('animation-name', 'none')
  await expect(result.locator('header svg path')).toHaveCSS('animation-name', 'none')
  const ring = result.getByRole('progressbar').locator('circle').last()
  expect(await ring.evaluate(node => parseFloat(getComputedStyle(node).transitionDuration))).toBeLessThan(0.001)
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    await expectInsideViewport(result)
    await expectPageFits(page, 'Role update confirmation')
    await expect(result.getByRole('button', { name: 'Done' })).toBeVisible()
    if ([320, 820, 1440].includes(viewport.width)) await page.screenshot({ path: info.outputPath(`role-update-${viewport.width}.png`) })
  }
  await result.getByRole('button', { name: 'Done' }).press('Enter')
  await expect(result).toBeHidden()
})
