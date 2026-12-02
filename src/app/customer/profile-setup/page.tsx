import { redirect } from 'next/navigation'
import { AuthWebsite } from '@/components/auth/auth-website'
import { readGoogleProfile } from '@/lib/customer/google'
import { getCustomerIdentity } from '@/lib/customer/identity'

export default async function ProfileSetup() {
  const identity = await getCustomerIdentity()
  if (!identity) redirect('/sign-in')
  if (identity.customerId) redirect('/customer')
  const profileNames = await readGoogleProfile()
  return <AuthWebsite mode="signup" profileEmail={identity.email} profileNames={profileNames} />
}
