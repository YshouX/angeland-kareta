import type { Metadata } from 'next'
import { websitePageTitle } from '@/lib/public-website'
import Link from 'next/link'
import { requireAdministrator } from '@/lib/admin/auth'
import { readAdminWebsiteCopy, readWebsiteGalleries } from '@/lib/admin/website'
import { WebsiteWorkspace } from './website-workspace'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Website') }
}

export default async function WebsitePage() {
  await requireAdministrator()
  const workspace = await Promise.all([
    readAdminWebsiteCopy(),
    readWebsiteGalleries(),
  ]).catch(error => {
    console.error('Admin Website content could not be loaded', error instanceof Error ? error.name : '')
    return null
  })
  return <section className="w-full min-w-0" aria-labelledby="admin-page-title">
    {workspace ? <WebsiteWorkspace {...workspace[0]} galleries={workspace[1]} />
      : <div className="admin-card grid justify-items-start gap-3 p-4 sm:p-6">
        <p role="alert">Website content is unavailable. Verify the Website database setup and try again.</p>
        <Link href="/admin/website" className="admin-button">Reload website content</Link>
      </div>}
  </section>
}
