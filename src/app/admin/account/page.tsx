import { AdminAccountForm } from '@/components/admin/admin-account-form'
import { requireAdministrator } from '@/lib/admin/auth'

export default async function AccountPage() {
  const user = await requireAdministrator()
  return <section className="admin-card admin-account-page" aria-labelledby="admin-page-title">
    <p className="admin-secondary">{user.email} · Administrator</p>
    <AdminAccountForm name={user.name} />
  </section>
}
