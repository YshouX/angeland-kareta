import type { ReactNode } from 'react'
import type { Metadata, Viewport } from 'next'
import { readPublicLogo, readPublicWebsiteName, websitePageTitle } from '@/lib/public-website'
import { requireCustomer } from '@/lib/customer/identity'
import { CustomerBookingUpdates } from '@/components/customer/customer-booking-updates'
import { CustomerShell } from '@/components/customer/shell'
import { PublicWebsiteUpdates } from '@/components/shared/public-website-updates'
import '../customer.css'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Customer Dashboard'), robots: { index: false, follow: false } }
}
export const viewport: Viewport = { viewportFit: 'cover', interactiveWidget: 'resizes-content' }

export default async function Layout({ children }: { children: ReactNode }) {
  const customer = await requireCustomer()
  const [websiteName, logoSrc] = await Promise.all([readPublicWebsiteName(), readPublicLogo()])
  return <><PublicWebsiteUpdates /><CustomerBookingUpdates /><CustomerShell firstName={customer.firstName ?? 'there'} name={customer.name}
    logoSrc={logoSrc} websiteName={websiteName}>{children}</CustomerShell></>
}
