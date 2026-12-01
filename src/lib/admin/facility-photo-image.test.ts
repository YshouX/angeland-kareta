import sharp from 'sharp'
import { expect, it, vi } from 'vitest'
import { type PhotoSelection } from '@/lib/facility-photo-crop'
import * as imageUpload from '@/lib/image-upload'
import { prepareFacilityPhoto } from './facility-photo-image'

it('renders the requested part of a rotated original from legacy pan and zoom metadata', async () => {
  const png = await sharp(Buffer.from(
    '<svg width="320" height="180"><rect width="320" height="90" fill="red"/><rect y="90" width="320" height="90" fill="blue"/></svg>',
  )).png().toBuffer()
  const source = { bytes: png, mime: 'image/png' as const }
  const crop = { y: 0, zoom: 2, rotation: 90 }

  for (const [x, expected] of [[1, [0, 0, 255]], [-1, [255, 0, 0]]] as const) {
    const jpeg = await prepareFacilityPhoto(source, { ...crop, x })
    expect(jpeg).not.toBeNull()
    const output = sharp(jpeg)
    const { width, height, format } = await output.metadata()
    expect([width, height]).toEqual([90, 51])
    expect(format).toBe('jpeg')
    const [red, green, blue] = await output.extract({ left: width / 2, top: Math.floor(height / 2), width: 1, height: 1 })
      .raw().toBuffer()
    expect([red, green, blue].map(value => value > 127 ? 255 : 0)).toEqual(expected)
  }
})

it('rejects decoded images that do not match the declared upload format', async () => {
  const bytes = await sharp({ create: { width: 16, height: 9, channels: 3, background: 'red' } }).png().toBuffer()
  await expect(prepareFacilityPhoto({ bytes, mime: 'image/jpeg' }, null)).rejects.toThrow('does not match its file type')
})

it('identifies a photo over the decoded pixel limit', async () => {
  const bytes = await sharp({ create: { width: 5001, height: 5000, channels: 3, background: 'green' } }).png().toBuffer()
  await expect(prepareFacilityPhoto({ bytes, mime: 'image/png' }, null)).rejects.toThrow('25 megapixels')
})

it('identifies unreadable bytes in a declared PNG', async () => {
  const bytes = Buffer.from('This is a synthetic invalid photo.')
  await expect(prepareFacilityPhoto({ bytes, mime: 'image/png' }, null)).rejects.toThrow('could not be opened')
})

it('reports a processor failure separately from invalid photo input', async () => {
  const processor = vi.spyOn(imageUpload, 'uploadImagePipeline').mockImplementationOnce(() => { throw new Error('Synthetic processor failure') })
  const log = vi.spyOn(console, 'error').mockImplementationOnce(() => {})
  try {
    await expect(prepareFacilityPhoto({ bytes: Buffer.from('fixture'), mime: 'image/png' }, null)).rejects.toMatchObject({
      status: 503,
      message: 'Photo processing is temporarily unavailable. Try again shortly.',
    })
    expect(log).toHaveBeenCalledWith('Managed photo processing failed', 'Error')
  } finally {
    log.mockRestore()
    processor.mockRestore()
  }
})

it.each(['jpeg', 'png', 'webp'] as const)('publishes a crop from a %s original', async format => {
  const bytes = await sharp({ create: { width: 160, height: 90, channels: 3, background: 'green' } }).toFormat(format).toBuffer()
  await expect(prepareFacilityPhoto({ bytes, mime: `image/${format}` }, null)).resolves.toBeInstanceOf(Buffer)
})

it.each([[640, 360], [640, 480], [480, 480], [321, 487]])('exports the entire %sx%s photograph', async (width, height) => {
  const bytes = await sharp({ create: { width, height, channels: 3, background: 'green' } }).png().toBuffer()
  const jpeg = await prepareFacilityPhoto({ bytes, mime: 'image/png' }, null)
  expect(await sharp(jpeg).metadata()).toMatchObject({ width, height })
})

it('exports arbitrary source pixels without resizing or enforcing a placement ratio', async () => {
  const bytes = await sharp(Buffer.from(
    '<svg width="4000" height="2200"><rect width="2000" height="2200" fill="#ff0000"/><rect x="2000" width="2000" height="2200" fill="#0000ff"/></svg>',
  )).png().toBuffer()
  const source = { bytes, mime: 'image/png' } as const
  const crop: PhotoSelection = { rotation: 0, box: { left: 2000, top: 400, width: 1920, height: 1370 } }
  const jpeg = await prepareFacilityPhoto(source, crop)
  expect(jpeg).not.toBeNull()
  const image = sharp(jpeg)
  expect(await image.metadata()).toMatchObject({ width: 1920, height: 1370 })
  const [red, green, blue] = await image.extract({ left: 20, top: 20, width: 1, height: 1 }).raw().toBuffer()
  expect([red, green, blue].map(value => value > 127 ? 255 : 0)).toEqual([0, 0, 255])
  await expect(prepareFacilityPhoto(source, { ...crop, box: { ...crop.box, left: 3900 } })).rejects.toThrow('Reset the crop')
  await expect(prepareFacilityPhoto(source, { ...crop, box: { ...crop.box, height: 1920 } })).rejects.toThrow('Reset the crop')
})

it('keeps transparent pixels and the selected freeform dimensions for a logo', async () => {
  const bytes = await sharp({ create: { width: 240, height: 420, channels: 4, background: 'transparent' } }).png().toBuffer()
  const crop: PhotoSelection = { rotation: 90, box: { left: 150, top: 20, width: 231, height: 170 } }
  const png = await prepareFacilityPhoto({ bytes, mime: 'image/png' }, crop, 'original', true)
  expect(await sharp(png).metadata()).toMatchObject({ width: 231, height: 170, hasAlpha: true, format: 'png' })
})
