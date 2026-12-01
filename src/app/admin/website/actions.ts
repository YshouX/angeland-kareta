'use server'

import { requireAdministrator } from '@/lib/admin/auth'
import { revalidateWebsite } from '@/lib/admin/revalidate-website'
import { saveWebsiteCopy, WebsiteInputError } from '@/lib/admin/website'
import { validateWebsiteCopy, validateWebsiteName, websiteFields, websiteNameLimit, type CopySection, type WebsiteCopy } from '@/lib/website-content'

export type WebsiteCopyResult = { section?: CopySection; message?: string; saved?: WebsiteCopy[CopySection] }

export async function publishCopy(_previous: WebsiteCopyResult, form: FormData): Promise<WebsiteCopyResult> {
  const { id } = await requireAdministrator()
  const requested = form.get('section')
  if (typeof requested !== 'string' || !Object.hasOwn(websiteFields, requested)) return { message: 'Choose a website section.' }
  const section = requested as CopySection
  const revision = form.get('revision')
  if (typeof revision !== 'string' || !/^[a-f0-9]{64}$/.test(revision)) return { section, message: 'Reload this section and try again.' }
  const heading = form.get('heading')
  const name = section === 'branding' ? validateWebsiteName(heading) : null
  const values = section === 'branding' ? (name ? { heading: name } : null) : validateWebsiteCopy(heading, form.get('description'))
  if (!values) return { section, message: section === 'branding'
    ? `Enter a website name of 1 to ${websiteNameLimit} characters on one line.`
    : 'Enter a one-line heading of up to 120 characters and an introduction of up to 500 characters.' }
  try {
    await saveWebsiteCopy(BigInt(id), revision, section, values)
  } catch (error) {
    if (error instanceof WebsiteInputError) return { section, message: error.message }
    console.error('Website copy could not be saved', error instanceof Error ? error.name : '')
    return { section, message: 'The website changes could not be saved. Try again.' }
  }
  revalidateWebsite()
  return { section, saved: values, message: section === 'branding' ? 'Website name published.' : 'Website changes published.' }
}
