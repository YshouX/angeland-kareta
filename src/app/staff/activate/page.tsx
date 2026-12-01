import Link from 'next/link'
import { ShieldCheck } from 'lucide-react'
import { redirect } from 'next/navigation'
import { getStaff } from '@/lib/admin/staff-auth'
import { staffLanding } from '@/lib/admin/staff-permissions'
import { StaffPasswordForm } from './password-form'

export default async function StaffActivationPage() {
  const staff = await getStaff()
  if (!staff) redirect('/sign-in')
  if (!staff.temporary) redirect(staffLanding(staff.permissions))
  return <main className="grid min-h-dvh place-items-center bg-explore px-4 py-5">
    <div className="w-full max-w-[25rem]">
      <section className="grid gap-5 rounded-panel border border-line bg-ivory p-5 shadow-lg sm:p-7" aria-labelledby="staff-password-title">
        <header className="grid justify-items-center gap-2 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-sage text-forest"><ShieldCheck size={23} aria-hidden /></span>
          <h1 id="staff-password-title" className="text-2xl leading-tight font-bold text-forest">Set your password</h1>
          <p className="text-sm text-muted">Create a secure password to complete your staff account setup.</p>
        </header>
        <StaffPasswordForm />
      </section>
      <Link href="/sign-in" className="mx-auto flex min-h-11 w-fit items-center text-sm font-semibold text-forest hover:underline">Return to sign in</Link>
    </div>
  </main>
}
