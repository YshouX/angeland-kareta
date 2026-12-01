import { expect, it } from 'vitest'
import { bundledLogo, defaultWebsiteName, readWebsiteCopy, validateWebsiteCopy, validateWebsiteName, websiteDefaults } from './website-content'
import { mediaImage } from './public-media-url'

it('keeps available presentation copy and falls back to the bundled text section by section', () => {
  const landing = { heading: 'A new day at Angeland', description: 'Walk the trails.' }
  expect(readWebsiteCopy({ landing, gallery: { heading: 'Incomplete' } })).toEqual({ ...websiteDefaults, landing })
  expect(readWebsiteCopy(null)).toEqual(websiteDefaults)
})

it('validates headings and multiline plain text before they can be published', () => {
  expect(validateWebsiteCopy(' A new heading ', ' First line\nSecond line ')).toEqual({ heading: 'A new heading', description: 'First line\nSecond line' })
  expect(validateWebsiteCopy('Two\nlines', 'Text')).toBeNull()
  expect(validateWebsiteCopy('Heading', 'a'.repeat(501))).toBeNull()
  expect(validateWebsiteCopy('Heading', 'Text\0')).toBeNull()
})

it('uses only known bundled URLs and recognizes safe uploaded image filenames', () => {
  expect(mediaImage('bundled/logo.png', 'Resort badge')?.url).toBe(bundledLogo)
  expect(mediaImage('website-uploads/../../private.png', '')).toBeNull()
  expect(mediaImage('website-uploads/42cfd3fb-70a5-4301-9e8c-dc442ba449e0.png', ''))
    .toMatchObject({ url: '/api/public/website-photos/42cfd3fb-70a5-4301-9e8c-dc442ba449e0.png', fit: 'contain' })
})
it('reads the published website name and preserves the default for older settings', () => {
  expect(readWebsiteCopy({ branding: { heading: '  Angeland Online  ' } }).branding.heading).toBe('Angeland Online')
  expect(readWebsiteCopy({ branding: { heading: '  ' } }).branding.heading).toBe(defaultWebsiteName)
  expect(readWebsiteCopy({}).branding.heading).toBe(defaultWebsiteName)
  expect(validateWebsiteName('two\nlines')).toBeNull()
  expect(validateWebsiteName('two\u2028lines')).toBeNull()
  expect(validateWebsiteName('x'.repeat(81))).toBeNull()
})
