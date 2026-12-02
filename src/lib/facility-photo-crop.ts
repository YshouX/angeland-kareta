export const facilityPhotoLimit = 4 * 1024 * 1024
export const facilityPhotoFormats = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const
export const facilityPhotoAspect = '16:9'
export const facilityCropZoom = 4
export const facilityPhotoPixels = 25_000_000

type LegacyCrop = { x: number; y: number; zoom: number; rotation: number }
export type PhotoSize = { width: number; height: number }
export type CropBox = PhotoSize & { left: number; top: number }
export type PhotoSelection = { box: CropBox; rotation: number }
export type FacilityCrop = LegacyCrop | PhotoSelection
export type PhotoAspect = typeof facilityPhotoAspect | 'original'
export const bound = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

export function readFacilityCrop(value: unknown): FacilityCrop | null {
  if (!value || typeof value !== 'object') return null
  const crop = value as FacilityCrop
  const { rotation } = crop
  if (![0, 90, 180, 270].includes(rotation)) return null
  if ('box' in crop) {
    if (!crop.box) return null
    const { left, top, width, height } = crop.box
    if (![left, top, width, height].every(n => Number.isFinite(n) && n >= 0 && n <= facilityPhotoPixels) ||
        width < 1 || height < 1) return null
    return { box: { left, top, width, height }, rotation }
  }
  const { x, y, zoom } = crop
  if (![x, y, zoom].every(Number.isFinite) || Math.abs(x) > 1 || Math.abs(y) > 1 ||
      zoom < 1 || zoom > facilityCropZoom) return null
  return { x, y, zoom, rotation }
}

export function photoCropSize(crop: FacilityCrop | null): PhotoSize | undefined {
  if (crop && 'box' in crop) return { width: Math.round(crop.box.width), height: Math.round(crop.box.height) }
}

export function rotatedPhotoSize(size: PhotoSize, angle: number): PhotoSize {
  return angle % 180 ? { width: size.height, height: size.width } : size
}

function legacyCropBox(size: PhotoSize, crop: LegacyCrop, aspect: PhotoAspect): CropBox {
  const ratio = aspect === 'original' ? size.width / size.height : 16 / 9
  const width = Math.min(size.width, Math.max(1, Math.min(size.width, size.height * ratio) / crop.zoom))
  const height = Math.min(size.height, Math.max(1, width / ratio))
  return {
    width, height,
    left: (size.width - width) * (1 - crop.x) / 2,
    top: (size.height - height) * (1 - crop.y) / 2,
  }
}

export function validSelection({ box }: PhotoSelection, size: PhotoSize) {
  const room = 1e-6 // Float geometry can end just past an exact pixel boundary.
  return box.left + box.width <= size.width + room && box.top + box.height <= size.height + room
}

export function cropPixels(box: CropBox, size: PhotoSize): CropBox {
  const width = bound(Math.round(box.width), 1, size.width)
  const height = bound(Math.round(box.height), 1, size.height)
  return {
    width, height,
    left: bound(Math.round(box.left + (box.width - width) / 2), 0, size.width - width),
    top: bound(Math.round(box.top + (box.height - height) / 2), 0, size.height - height),
  }
}

export function fullPhotoSelection(size: PhotoSize): PhotoSelection {
  return { rotation: 0, box: { left: 0, top: 0, ...size } }
}

export function initialPhotoSelection(size: PhotoSize, crop: FacilityCrop | null, legacyAspect: PhotoAspect): PhotoSelection {
  if (!crop) return fullPhotoSelection(size)
  const rotated = rotatedPhotoSize(size, crop.rotation)
  if ('box' in crop) return validSelection(crop, rotated) ? crop : fullPhotoSelection(size)
  return { rotation: crop.rotation, box: legacyCropBox(rotated, crop, legacyAspect) }
}

export const cropHandles = {
  nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0],
  se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0],
} as const
export type CropHandle = keyof typeof cropHandles

export function adjustCropBox(box: CropBox, size: PhotoSize, handle: CropHandle | 'move', dx: number, dy: number): CropBox {
  if (handle === 'move') return { ...box,
    left: bound(box.left + dx, 0, size.width - box.width),
    top: bound(box.top + dy, 0, size.height - box.height),
  }
  const [x, y] = cropHandles[handle]
  const right = box.left + box.width
  const bottom = box.top + box.height
  const left = x < 0 ? bound(box.left + dx, 0, right - 1) : box.left
  const top = y < 0 ? bound(box.top + dy, 0, bottom - 1) : box.top
  return { left, top,
    width: (x > 0 ? bound(right + dx, left + 1, size.width) : right) - left,
    height: (y > 0 ? bound(bottom + dy, top + 1, size.height) : bottom) - top,
  }
}

export function rotatePhotoCrop(crop: PhotoSelection, original: PhotoSize, angle: -90 | 90): PhotoSelection {
  const { left, top, width, height } = crop.box
  const rotation = (crop.rotation + angle + 360) % 360
  const size = rotatedPhotoSize(original, rotation)
  const box = {
    left: angle === 90 ? Math.max(0, size.width - top - height) : top,
    top: angle === 90 ? left : Math.max(0, size.height - left - width),
    width: height, height: width,
  }
  return { rotation, box }
}
