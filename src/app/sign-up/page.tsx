import type { Metadata } from 'next'
import { websitePageTitle } from '@/lib/public-website'
import { AuthWebsite } from '@/components/auth/auth-website'
import { listLocations } from '@/lib/customer/profile'
import { loadActiveFacilitySelection } from '@/lib/customer/facilities'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Create a Customer Account', '—') }
}

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ facility?: string | string[]; error?: string }> }) {
  const { facility, error } = await searchParams
  const [locations, selection] = await Promise.all([
    listLocations().catch(() => []),
    loadActiveFacilitySelection(typeof facility === 'string' ? facility : undefined),
  ])
  return <AuthWebsite mode="signup" locations={locations} facilityId={selection?.id} facilityName={selection?.name}
    initialStatus={error ? 'Google sign-up could not be completed. Try again, or sign in if you already have an account.' : undefined} />
}
