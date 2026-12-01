import type { ReactNode } from 'react'
import type { Metadata } from 'next'
import { readPublicWebsiteName, websitePageTitle } from '@/lib/public-website'
import { AdminShell } from '@/components/admin/admin-shell'
import { PublicWebsiteUpdates } from '@/components/shared/public-website-updates'
import { requireWorkspace } from '@/lib/admin/staff-auth'
import { readAdminBranding } from '@/lib/admin/branding'
import { dateLabel, manilaDate } from '@/lib/admin/report-filters'
import './admin.css'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Admin'), robots: { index: false, follow: false } }
}

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireWorkspace()
  const date = dateLabel(manilaDate(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const [websiteName, branding] = await Promise.all([
    readPublicWebsiteName(),
    readAdminBranding().catch(error => {
      console.error('Admin branding failed', error)
      return {}
    }),
  ])
  return <><PublicWebsiteUpdates adminWorkspace /><AdminShell name={user.name} date={date} branding={{ ...branding, websiteName }}
    grants={user.administrator ? undefined : user.permissions}>{children}</AdminShell></>
}
