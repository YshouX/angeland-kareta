import { revalidatePath } from 'next/cache'

export function revalidateFacilities(id: string) {
  revalidatePath('/admin/facilities')
  revalidatePath('/admin/facilities/' + id)
  revalidatePath('/customer/facilities')
  revalidatePath('/customer/facilities/' + id)
  revalidatePath('/')
}
