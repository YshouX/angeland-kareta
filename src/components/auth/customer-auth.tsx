'use client'

import { useRouter } from 'next/navigation'
import {
  beginCustomerGoogle, completeCustomerProfile, confirmCustomerCode, registerCustomer, resetCustomerPassword, sendCustomerCode, signInReserba,
} from '@/app/customer/actions'
import type { LocationOption } from '@/lib/customer/profile'
import type { FacilityImage } from '@/lib/customer/facility-options'
import { bookingHref } from '@/lib/customer/booking-options'
import AuthPage, { authHref, type AuthMode } from './auth-page'
import type { CustomerRegistration } from './customer-signup-form'
import { PasswordRecovery } from './password-recovery'

const codes = { send:sendCustomerCode, confirm:confirmCustomerCode }

export function CustomerAuth({ mode, facilityId, facilityName, initialStatus, locations = [], profileEmail, profileNames, logoSrc, slides, websiteName }: {
  mode: AuthMode; facilityId?: string; facilityName?: string; initialStatus?: string; locations?: LocationOption[]; profileEmail?: string
  profileNames?: CustomerRegistration['profileNames']
  logoSrc?: string; slides?: FacilityImage[]; websiteName: string
}) {
  const router = useRouter()
  const customerDestination = facilityId ? bookingHref(facilityId) : '/customer'
  async function signIn(email: string, password: string, remember: boolean) {
    const result = await signInReserba(email,password,remember)
    if (result.destination) router.replace(result.destination === '/customer' ? customerDestination : result.destination)
    return result.error ?? null
  }
  async function google() {
    const result = await beginCustomerGoogle(mode)
    if (result.url) window.location.assign(result.url)
    else throw new Error(result.error)
  }
  async function register(input: Record<string,string>) {
    const error = await (profileEmail ? completeCustomerProfile(input) : registerCustomer(input))
    if (!error) router.replace(customerDestination)
    return error
  }
  return <AuthPage mode={mode} facilityId={facilityId} facilityName={facilityName} initialStatus={initialStatus} onSignIn={signIn} onGoogleRegistration={google} logoSrc={logoSrc} slides={slides} websiteName={websiteName}
    customer={mode === 'signup' ? { locations,codes,register,profileEmail,profileNames } : undefined}
    recovery={mode === 'reset' ? <PasswordRecovery actions={codes} reset={resetCustomerPassword} signInHref={authHref('signin', facilityId)} /> : undefined} />
}
