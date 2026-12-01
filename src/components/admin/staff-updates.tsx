'use client'

import { LiveRefresh } from '@/components/shared/live-refresh'

export function StaffUpdates({ management = false }: { management?: boolean }) {
  return <LiveRefresh url={management ? '/api/admin/staff-management/events' : '/api/staff/access-events'} event="staff-updated" />
}
