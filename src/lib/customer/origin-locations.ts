export const customerOriginCodePrefix = 'psgc:'

export type LocationOption = { id: string; label: string }

export function normalizeLocationSearch(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

export function searchOriginLocations(locations: LocationOption[], text: string) {
  const words = normalizeLocationSearch(text).split(/[\s,]+/).filter(Boolean)
  return locations.filter(location => {
    const label = normalizeLocationSearch(location.label)
    return words.every(word => label.includes(word))
  }).slice(0, 10)
}
