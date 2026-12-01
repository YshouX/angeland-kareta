import type { Metadata } from 'next'
import { websitePageTitle } from '@/lib/public-website'
import { AuthWebsite } from '@/components/auth/auth-website'
import { loadActiveFacilitySelection } from '@/lib/customer/facilities'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Forgot Password', '—') }
}

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ facility?: string | string[] }> }) {
  const { facility } = await searchParams
  const selection = await loadActiveFacilitySelection(typeof facility === 'string' ? facility : undefined)
  return <AuthWebsite mode="reset" facilityId={selection?.id} facilityName={selection?.name} />
}
