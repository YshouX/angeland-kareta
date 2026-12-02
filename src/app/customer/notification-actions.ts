'use server'

import { getCustomerIdentity } from '@/lib/customer/identity'
import { markCustomerNotifications, validNotificationKey, validNotificationTimestamp } from '@/lib/customer/notifications'
import type { ReadNotifications } from '@/lib/shared/notification-panel'

export async function markCustomerNotificationsRead(selection: ReadNotifications) {
  const identity = await getCustomerIdentity()
  if (!identity?.customerId || !selection || typeof selection !== 'object') return false
  const owner = { customerId: identity.customerId, userId: identity.userId }
  if ('id' in selection) return validNotificationKey(selection.id) && markCustomerNotifications(owner, { id: selection.id })
  return validNotificationTimestamp(selection.through) && markCustomerNotifications(owner, { through: selection.through })
}
