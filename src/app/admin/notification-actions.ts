'use server'

import { facilityId } from '@/lib/customer/facility-options'
import { markAdminNotifications, notificationActor } from '@/lib/admin/notifications'

export async function markNotificationsRead(selection: { id: string } | { through: string }) {
  if (!selection || typeof selection !== 'object') return false
  const actor = await notificationActor()
  const one = 'id' in selection
  const id = facilityId(one ? selection.id : selection.through)
  if (!actor || !id) return false
  return markAdminNotifications(actor, one ? { id } : { through: id })
}
