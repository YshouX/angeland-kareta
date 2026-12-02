import type { FacilityImage } from '@/lib/customer/facility-options'
import { resortMaps } from '@/data/facilities'
import { facilityPhotoAspect, type PhotoSize } from './facility-photo-crop'

export const websiteTabs = ['branding', 'landing', 'gallery', 'location', 'authentication'] as const
export type WebsiteTab = (typeof websiteTabs)[number]
export const mapAreas = ['agos', 'balete', 'siklab'] as const
export type MapArea = (typeof mapAreas)[number]
export type WebsiteScope = Exclude<WebsiteTab, 'location'> | MapArea
export const websiteScopes = [...websiteTabs.filter(tab => tab !== 'location'), ...mapAreas] as WebsiteScope[]
export const websitePhotoLimit = { branding: 1, landing: 1, gallery: 24, authentication: 6, agos: 1, balete: 1, siklab: 1 } satisfies Record<WebsiteScope, number>
export const websitePlacement = { branding: 'logo', landing: 'landing_hero', gallery: 'landing_gallery', authentication: 'auth_slide' } as const
export const isMapArea = (scope: WebsiteScope): scope is MapArea => (mapAreas as readonly string[]).includes(scope)
export const websiteAspect = (scope: WebsiteScope) => scope === 'branding' || isMapArea(scope) ? 'original' : facilityPhotoAspect

export const bundledPark = '/assets/public%20picture/angeland-kareta.jpg'
export const bundledParkAlt = 'Resort grounds and swimming area at Angeland Kareta Falls Nature Park'
export const bundledLogo = '/assets/public%20picture/angeland-logo.png'
export const bundledWebsiteImages: Record<string, string> = {
  'bundled/park.jpg': bundledPark,
  'bundled/logo.png': bundledLogo,
  ...Object.fromEntries(mapAreas.map(area => [`bundled/pook-${area}.png`, `/${resortMaps[area].src}`])),
}

export const websiteFields = {
  branding: { heading: 'Website Name' },
  landing: { heading: 'Hero headline', description: 'Hero introduction' },
  gallery: { heading: 'Explore the Park heading', description: 'Explore the Park introduction' },
  location: { heading: 'Map heading', description: 'Map introduction' },
} as const
export type CopySection = keyof typeof websiteFields
type EditorialSection = Exclude<CopySection, 'branding'>
export type WebsiteCopy = Record<EditorialSection, { heading: string; description: string }> &
  { branding: { heading: string; description?: never } }
export const defaultWebsiteName = 'Reserba Angeland'
export const websiteNameLimit = 80
export const websiteDefaults: WebsiteCopy = {
  branding: { heading: defaultWebsiteName },
  landing: {
    heading: 'Spend a day by Kareta Falls.',
    description: 'Come for a day tour, stay overnight, or bring your group to Angeland Kareta Falls Nature Park in Doña Remedios Trinidad, Bulacan.',
  },
  gallery: { heading: 'More than a view of the falls.', description: 'Take the trail, linger by the water, then settle in for the rest of the day.' },
  location: { heading: 'Explore the resort map.', description: 'Choose an area to see its cottages, swimming spots, and amenities.' },
}
export const copySections = Object.keys(websiteFields) as CopySection[]

export const defaultGallery = [
  { url: bundledPark, alt: 'Swimming pool & falls' },
  { url: bundledPark, alt: 'Kawa Bath' },
  { url: bundledPark, alt: 'The falls' },
]
export const defaultSlides = [
  { url: bundledPark, alt: 'A place to pause by the water.' },
  { url: bundledPark, alt: 'Stay a little longer.' },
  { url: bundledPark, alt: 'Make room for the whole group.' },
]
export type WebsiteMedia = {
  logo?: FacilityImage; hero?: FacilityImage; gallery: FacilityImage[]; slides: FacilityImage[];
  maps: Partial<Record<MapArea, FacilityImage & { dimensions?: PhotoSize }>>
}
export type PublicWebsite = WebsiteMedia & { copy: WebsiteCopy }
export const defaultWebsite: PublicWebsite = { copy: websiteDefaults, gallery: defaultGallery, slides: defaultSlides, maps: {} }

export function readWebsiteCopy(value: unknown): WebsiteCopy {
  const stored = value && typeof value === 'object' ? value as Partial<WebsiteCopy> : {}
  return {
    branding: { heading: validateWebsiteName(stored.branding?.heading) ?? defaultWebsiteName },
    landing: readSection('landing'), gallery: readSection('gallery'), location: readSection('location'),
  }
  function readSection(section: EditorialSection) {
    const copy = stored[section]
    return typeof copy?.heading === 'string' && typeof copy.description === 'string'
      ? { heading: copy.heading, description: copy.description } : websiteDefaults[section]
  }
}

export function validateWebsiteName(value: unknown) {
  const name = typeof value === 'string' ? value.trim() : ''
  return name && name.length <= websiteNameLimit && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(name) ? name : null
}

export function validateWebsiteCopy(heading: FormDataEntryValue | null, description: FormDataEntryValue | null) {
  const title = typeof heading === 'string' ? heading.trim() : ''
  const intro = typeof description === 'string' ? description.trim() : ''
  if (!title || title.length > 120 || /\p{Cc}/u.test(title) || !intro || intro.length > 500 || /\p{Cc}/u.test(intro.replace(/[\r\n\t]/g, ''))) return null
  return { heading: title, description: intro }
}
