import { CalendarDays, House, LayoutDashboard, Users, Wallet } from 'lucide-react'
import type { staffPermissions } from '@/lib/admin/staff-permissions'

type RoleModule = typeof staffPermissions[number]['module']

export const roleModuleIcons = { Dashboard: LayoutDashboard, Reservations: CalendarDays, Payments: Wallet, Customers: Users, Facilities: House }

export function roleViewLabel(module: RoleModule) {
  return module === 'Dashboard' ? 'View operational summaries' : 'View records'
}
