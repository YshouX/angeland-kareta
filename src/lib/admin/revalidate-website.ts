import { revalidatePath } from 'next/cache'

export function revalidateWebsite() {
  for (const path of ['/', '/sign-in', '/sign-up', '/forgot-password', '/customer/profile-setup', '/admin/website']) revalidatePath(path)
  revalidatePath('/admin', 'layout')
  revalidatePath('/customer', 'layout')
}
