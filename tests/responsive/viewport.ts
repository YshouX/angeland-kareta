import { expect, type Locator, type Page } from '@playwright/test'

export const viewports = [
  { width: 320, height: 568 }, { width: 360, height: 800 },
  { width: 375, height: 812 }, { width: 390, height: 844 },
  { width: 414, height: 896 }, { width: 430, height: 932 },
  { width: 768, height: 1024 }, { width: 820, height: 1180 }, { width: 834, height: 1194 },
  { width: 1024, height: 768 }, { width: 1194, height: 834 },
  { width: 1280, height: 800 }, { width: 1366, height: 768 },
  { width: 1440, height: 900 }, { width: 1920, height: 1080 }, { width: 2560, height: 1440 },
] as const

export async function expectPageFits(page: Page, label: string) {
  await page.evaluate(() => document.fonts.ready)
  await expect.poll(() => page.evaluate(() => {
    const root = document.documentElement
    return root.scrollWidth - root.clientWidth
  }), { message: label + ' should fit horizontally' }).toBeLessThanOrEqual(1)
}

export async function expectInsideViewport(control: Locator) {
  await expect(control).toBeVisible()
  await expect.poll(() => control.evaluate(element => {
    const box = element.getBoundingClientRect()
    return box.left >= -1 && box.top >= -1 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1
  })).toBe(true)
}
