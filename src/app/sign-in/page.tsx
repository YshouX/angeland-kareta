import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { websitePageTitle } from '@/lib/public-website'
import { AuthWebsite } from '@/components/auth/auth-website'
import { loadActiveFacilitySelection } from '@/lib/customer/facilities'
import { bookingHref } from '@/lib/customer/booking-options'
import { getCustomerIdentity } from '@/lib/customer/identity'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Sign In', '—') }
}

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ facility?: string | string[]; adminAccess?: string; error?: string; reset?: string }> }) {
  const { facility, adminAccess, error, reset } = await searchParams
  const selection = await loadActiveFacilitySelection(typeof facility === 'string' ? facility : undefined)
  if (selection && (await getCustomerIdentity())?.customerId) redirect(bookingHref(selection.id))
  const status = adminAccess === 'denied' ? 'An active Administrator session is required.'
    : reset === 'complete' ? 'Your password was updated. Sign in with your new password.'
    : error === 'GoogleUnavailable' ? 'Google sign-in is currently unavailable. Try again later or sign in with your password.'
    : error ? 'Google sign-in could not be completed. Try again, or sign in with your password to link Google from Account.' : ''
  return <AuthWebsite mode="signin" facilityId={selection?.id} facilityName={selection?.name} initialStatus={status} />
}
