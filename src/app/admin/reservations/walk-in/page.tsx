import { redirect } from 'next/navigation'
import { requireWorkspace } from '@/lib/admin/staff-auth'

export default async function WalkInPage() {
  await requireWorkspace('reservations.create')
  redirect('/admin/reservations')
}
