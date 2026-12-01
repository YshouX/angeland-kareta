import { redirect } from 'next/navigation'
import { AuthWebsite } from '@/components/auth/auth-website'
import { readGoogleProfile } from '@/lib/customer/google'
import { getCustomerIdentity } from '@/lib/customer/identity'
import { listLocations } from '@/lib/customer/profile'

export default async function ProfileSetup() {
  const identity = await getCustomerIdentity()
  if (!identity) redirect('/sign-in')
  if (identity.customerId) redirect('/customer')
  const [locations, profileNames] = await Promise.all([listLocations().catch(() => []), readGoogleProfile()])
  return <AuthWebsite mode="signup" locations={locations} profileEmail={identity.email} profileNames={profileNames} />
}
