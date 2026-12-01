import type { Metadata } from 'next'
import { websitePageTitle } from '@/lib/public-website'
import Link from 'next/link'
import { CalendarDays, CheckCircle2, KeyRound, Mail, MapPin, Pencil, Phone, ShieldCheck, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AccountProfileForm } from '@/components/customer/account-profile-form'
import { AccountPasswordDialog } from '@/components/customer/account-password-dialog'
import { AccountGoogleLink } from '@/components/customer/account-google-link'
import { StatusBadge } from '@/components/customer/status-badge'
import { dateLabel, manilaDate, type SearchParams } from '@/lib/admin/report-filters'
import { loadCustomerAccount } from '@/lib/customer/account'
import { requireCustomer } from '@/lib/customer/identity'
import { googleConfigured } from '@/lib/customer/google'
import { listLocations } from '@/lib/customer/profile'
import './account.css'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Account') }
}

export default async function MyAccountPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [owner, params] = await Promise.all([requireCustomer(), searchParams])
  const editing = params.edit === '1'
  const [account, locations] = await Promise.all([loadCustomerAccount(owner), editing ? listLocations() : []])
  if (!account) return <section className="customer-panel mt-3 w-full p-4">
    <h2>Profile unavailable</h2><p className="customer-secondary mt-1">Sign in again to access your profile.</p>
  </section>

  const { profile } = account
  const fields = [
    [UserRound, 'Name', [profile.firstName, profile.middleName, profile.lastName, profile.suffix].filter(Boolean).join(' ')],
    [Phone, 'Contact number', profile.contactNumber],
    [CalendarDays, 'Date of birth', profile.dateOfBirth ? dateLabel(profile.dateOfBirth) : ''],
    [MapPin, 'Origin location', account.origin],
  ] as const
  const methods = [account.password && 'Email and password', account.google && 'Google'].filter(Boolean).join(', ')
  const [local, domain] = account.email.split('@')
  const maskedEmail = domain ? `${local.length > 1 ? local[0] : ''}•••@${domain}` : '•••'

  return <div className="my-account @container grid w-full min-w-0 gap-3 pt-3 md:pt-4">
    {!editing && params.saved === '1' && <p role="status" className="flex items-center gap-2 rounded-lg border border-line bg-sage p-3 text-sm font-semibold text-forest">
      <CheckCircle2 size={18} aria-hidden="true" />Profile saved.
    </p>}
    <div className="grid items-start gap-3 @2xl:grid-cols-2">
    <section className="customer-panel min-w-0 p-3.5 sm:p-4" aria-labelledby="personal-details">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="personal-details" className="flex items-center gap-2"><UserRound size={18} aria-hidden="true" />Personal details</h2>
        {!editing && <Button asChild variant="outline" className="min-h-11 gap-2 rounded-lg">
          <Link href="/customer/account?edit=1" prefetch={false}><Pencil size={16} aria-hidden="true" />Edit profile</Link>
        </Button>}
      </div>
      {editing ? <>
        {!locations.length && <p className="mt-2 text-sm text-error" role="status">Origin locations are unavailable. Try again later.</p>}
        <AccountProfileForm profile={profile} locations={locations} today={manilaDate()} />
      </> : <dl className="mt-3 grid gap-x-5 gap-y-3 sm:grid-cols-2">
        {fields.map(([Icon, label, value]) => <div className="min-w-0" key={label}>
          <dt className="flex items-center gap-2 text-sm text-muted"><Icon size={16} className="shrink-0 text-forest" aria-hidden />{label}</dt>
          <dd className="mt-0.5 font-semibold text-ink">{value || 'Not provided'}</dd>
        </div>)}
      </dl>}
    </section>
    <section className="customer-panel min-w-0 p-3.5 sm:p-4" aria-labelledby="sign-in-security">
      <h2 id="sign-in-security" className="flex items-center gap-2"><ShieldCheck size={18} aria-hidden="true" />Sign-in and security</h2>
      <dl className="mt-3 grid gap-3">
        <div className="min-w-0"><dt className="flex items-center gap-2 text-sm text-muted"><Mail size={16} className="text-forest" aria-hidden />Sign-in email</dt>
          <dd className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-ink">
            <strong className="min-w-0">{account.email}</strong>
            <StatusBadge status={account.emailVerified ? 'Verified' : 'Unverified'} />
          </dd>
        </div>
        <div><dt className="flex items-center gap-2 text-sm text-muted"><KeyRound size={16} className="text-forest" aria-hidden />Sign-in method</dt>
          <dd className="mt-0.5 font-semibold text-ink">{methods || 'Unavailable'}</dd>
        </div>
      </dl>
      {account.password && <AccountPasswordDialog maskedEmail={maskedEmail} />}
      {account.password && !account.google && googleConfigured() && <AccountGoogleLink />}
      {params.google === 'linked' && account.google && <p role="status" className="mt-3 text-sm font-semibold text-forest">Google sign-in linked.</p>}
      {params.google === 'failed' && <p role="status" className="mt-3 text-sm text-error">Google could not be linked. Use a Google account with the same verified email and try again.</p>}
    </section>
    </div>
  </div>
}
