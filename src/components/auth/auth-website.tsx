import type { ComponentProps } from 'react'
import { CustomerAuth } from './customer-auth'
import { PublicWebsiteUpdates } from '@/components/shared/public-website-updates'
import { readPublicWebsite } from '@/lib/public-website'

export async function AuthWebsite(props: Omit<ComponentProps<typeof CustomerAuth>, 'logoSrc' | 'slides' | 'websiteName'>) {
  const { logo, slides, copy } = await readPublicWebsite()
  return <><PublicWebsiteUpdates /><CustomerAuth {...props} logoSrc={logo?.url} slides={slides} websiteName={copy.branding.heading} /></>
}
