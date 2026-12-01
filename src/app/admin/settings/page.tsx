import type { Metadata } from 'next'
import { websitePageTitle } from '@/lib/public-website'
import Link from 'next/link'
import { requireAdministrator } from '@/lib/admin/auth'
import { readSettings } from '@/lib/admin/settings'
import { pesos } from '@/lib/customer/balance'
import { bookingDepositCents } from '@/lib/customer/booking'
import { checkoutConfig } from '@/lib/customer/paymongo'
import { walletSettings } from '@/lib/customer/payment-proof'
import { SettingsForm } from './settings-form'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await websitePageTitle('Settings') }
}

export default async function SettingsPage() {
  const { name, email } = await requireAdministrator()
  const settings = await readSettings().catch(() => {
    console.error('Admin resort settings are unavailable')
    return null
  })

  return <section className="w-full min-w-0" aria-labelledby="admin-page-title">
    {settings ? <SettingsForm initial={settings} account={{ name, email }}
      deposit={pesos(bookingDepositCents())} wallet={walletSettings()} checkout={!!checkoutConfig()} />
      : <div className="admin-card grid justify-items-start gap-3 p-4">
      <p role="alert">Resort settings are unavailable.</p>
      <Link href="/admin/settings" className="admin-button min-h-11">Reload settings</Link>
    </div>}
  </section>
}
