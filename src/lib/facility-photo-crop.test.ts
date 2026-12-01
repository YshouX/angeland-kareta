import { expect, it } from 'vitest'
import {
  adjustCropBox, cropHandles, cropPixels, fullPhotoSelection, initialPhotoSelection, readFacilityCrop,
  rotatePhotoCrop, rotatedPhotoSize, validSelection, type CropHandle,
} from './facility-photo-crop'

const size = { width: 600, height: 400 }
const handles = Object.keys(cropHandles) as CropHandle[]
const box = { left: 140, top: 110, width: 320, height: 180 }

it.each(handles)('resizes freely from %s while preserving the opposite anchor', handle => {
  const [x, y] = cropHandles[handle]
  const smaller = adjustCropBox(box, size, handle, -30 * x, -20 * y)
  expect(smaller.width).toBe(box.width - 30 * Math.abs(x))
  expect(smaller.height).toBe(box.height - 20 * Math.abs(y))
  expect(smaller.left + smaller.width * (1 - x) / 2).toBeCloseTo(box.left + box.width * (1 - x) / 2)
  expect(smaller.top + smaller.height * (1 - y) / 2).toBeCloseTo(box.top + box.height * (1 - y) / 2)
  const larger = adjustCropBox(box, size, handle, 10000 * x, 10000 * y)
  expect(validSelection({ box: larger, rotation: 0 }, size)).toBe(true)
})

it('moves or resizes freely within the image and round-trips a rotated selection', () => {
  const freeform = adjustCropBox(box, size, 'nw', -10000, -10000)
  expect(freeform).toEqual({ left: 0, top: 0, width: 460, height: 290 })
  const moved = adjustCropBox(freeform, size, 'move', 10000, -10000)
  expect(moved).toEqual({ ...freeform, left: 140 })
  const crop = { box: moved, rotation: 0 }
  const turned = rotatePhotoCrop(crop, size, 90)
  expect(turned).toEqual({ box: { left: 110, top: 140, width: 290, height: 460 }, rotation: 90 })
  expect(rotatePhotoCrop(turned, size, -90)).toEqual(crop)
})

it('keeps old crop metadata and accepts arbitrary rectangles for recommended placements', () => {
  const saved = { x: 1, y: 0, zoom: 2, rotation: 90 }
  expect(readFacilityCrop(saved)).toEqual(saved)
  const crop = initialPhotoSelection(size, saved, '16:9')
  const rotated = rotatedPhotoSize(size, crop.rotation)
  expect(crop.box.left).toBe(0)
  expect(readFacilityCrop(crop)).toEqual(crop)
  expect(initialPhotoSelection(size, crop, '16:9')).toEqual(crop)
  const square = { ...crop, box: { left: 0, top: 40, width: 120, height: 120 } }
  expect(readFacilityCrop({ ...square, ratio: 'original' })).toEqual(square)
  expect(initialPhotoSelection(size, square, '16:9')).toEqual(square)
  expect(readFacilityCrop({ ...crop, box: { ...crop.box, left: -0.1 } })).toBeNull()
  expect(cropPixels({ ...crop.box, width: 191.7, height: 107.8 }, rotated)).toMatchObject({ width: 192, height: 108 })
})

it('starts with the entire portrait on a 16:9 placement', () => {
  const portrait = { width: 321, height: 487 }
  expect(initialPhotoSelection(portrait, null, '16:9')).toEqual(fullPhotoSelection(portrait))
  expect(fullPhotoSelection(portrait)).toEqual({ rotation: 0, box: { left: 0, top: 0, ...portrait } })
})
