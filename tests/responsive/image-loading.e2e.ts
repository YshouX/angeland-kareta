import { expect, test } from '@playwright/test'
import { expectPageFits, viewports } from './viewport'

const heroSection = 'section[aria-labelledby="hero-title"]'
const skeleton = '[data-slot="skeleton"]'
const heroSource = '**/_next/image?**'

test('the hero reserves its frame and paints even while hydration is blocked', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const images = Promise.withResolvers<void>()
  const scripts = Promise.withResolvers<void>()
  await page.route(heroSource, async route => { await images.promise; await route.continue() })
  await page.route('**/_next/static/chunks/**', async route => {
    if (route.request().resourceType() === 'script') await scripts.promise
    await route.continue()
  })

  try {
    const request = page.waitForRequest(heroSource)
    await page.goto('/', { waitUntil: 'commit' })
    await request
    const frame = page.locator(heroSection).locator('[data-image-state]')
    const image = frame.getByRole('img')
    await expect(frame).toHaveAttribute('aria-busy', 'true')
    await expect(frame.locator(skeleton)).toHaveAttribute('aria-hidden', 'true')
    await expect(frame.locator(skeleton)).toHaveCSS('animation-name', 'none')
    await expect(image).toHaveAttribute('fetchpriority', 'high')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const reserved = await frame.boundingBox()
    expect(reserved?.width).toBeGreaterThan(0)
    expect(reserved?.height).toBeGreaterThan(0)

    images.resolve()
    await image.evaluate((element: HTMLImageElement) => element.decode())
    await expect(image).toHaveCSS('opacity', '1')
    await expect(image).toHaveCSS('visibility', 'visible')
    expect(await frame.boundingBox()).toEqual(reserved)

    scripts.resolve()
    await expect(frame).toHaveAttribute('data-image-state', 'ready')
    await expect(frame.locator(skeleton)).toHaveCount(0)
    for (const viewport of viewports) {
      await page.setViewportSize(viewport)
      await expectPageFits(page, `ready hero at ${viewport.width}px`)
      await expect(frame.locator(skeleton)).toHaveCount(0)
    }
  } finally {
    images.resolve()
    scripts.resolve()
  }
})

test('a failed hero clears the skeleton and keeps its frame', async ({ page }) => {
  const images = Promise.withResolvers<void>()
  await page.route(heroSource, async route => { await images.promise; await route.abort() })
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const frame = page.locator(heroSection).locator('[data-image-state]')
    await expect(frame.locator(skeleton)).toBeVisible()
    const reserved = await frame.boundingBox()

    images.resolve()
    await expect(frame).toHaveAttribute('aria-busy', 'false')
    await expect(frame.getByText('Photo unavailable')).toBeVisible()
    await expect(frame.locator(skeleton)).toHaveCount(0)
    expect(await frame.boundingBox()).toEqual(reserved)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  } finally { images.resolve() }
})

test('changing the published area map starts a separate loading state', async ({ page }) => {
  const maps = Promise.withResolvers<void>()
  try {
    await page.goto('/')
    const section = page.locator('#resort-map')
    const frame = section.locator('figure [data-image-state]')
    await frame.scrollIntoViewIfNeeded()
    await expect(frame).toHaveAttribute('data-image-state', 'ready')
    await page.route(/\/(?:assets\/resort-maps\/pook-balete\.png|api\/public\/website-photos\/[^/?]+)(?:\?|$)/,
      async route => { await maps.promise; await route.continue() })
    await section.getByRole('tab', { name: 'Pook Balete' }).click()
    await expect(frame).toHaveAttribute('data-image-state', 'loading')
    await expect(frame.locator(skeleton)).toBeVisible()
    const reserved = await frame.boundingBox()
    await expect(section.getByRole('button', { name: 'View Full Map' })).toBeEnabled()

    maps.resolve()
    await expect(frame).toHaveAttribute('data-image-state', 'ready')
    await expect(frame.locator(skeleton)).toHaveCount(0)
    expect(await frame.boundingBox()).toEqual(reserved)
  } finally { maps.resolve() }
})
