import LandingPage from '@/components/public/landing-page'
import { readPublicSettings } from '@/lib/admin/settings'
import { loadPublicFacilities } from '@/lib/customer/facilities'
import { readPublicWebsite } from '@/lib/public-website'
import { PublicWebsiteUpdates } from '@/components/shared/public-website-updates'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const [settings, facilities, website] = await Promise.all([readPublicSettings(), loadPublicFacilities(), readPublicWebsite()])
  return <><PublicWebsiteUpdates /><LandingPage settings={settings} facilities={facilities} website={website} /></>
}
