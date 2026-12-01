'use server'

import { revalidatePath } from 'next/cache'
import { requireAdministrator } from '@/lib/admin/auth'
import { saveSettings } from '@/lib/admin/settings'
import { settingsSections, validateSettings, type SettingsResult, type SettingsSection } from '@/lib/admin/settings-fields'

export async function updateSettings(_state: SettingsResult, form: FormData): Promise<SettingsResult> {
  const admin = await requireAdministrator()
  const requestedSection = form.get('section')
  if (typeof requestedSection !== 'string' || !Object.hasOwn(settingsSections, requestedSection)) {
    return { message: 'Open an editable settings tab before saving.' }
  }
  const section = requestedSection as SettingsSection
  const { values, errors } = validateSettings(form, section)
  if (Object.keys(errors).length) return { errors }
  const revision = form.get('revision')
  if (typeof revision !== 'string' || !revision || revision.length > 100) {
    return { message: 'Reload the page before saving.' }
  }

  let saved
  try {
    saved = await saveSettings(BigInt(admin.id), revision, section, values)
  } catch {
    console.error('Resort settings could not be saved')
    return { message: 'Settings could not be saved. Try again.' }
  }
  if (!saved) return { message: 'Settings changed in another session. Reload to review the latest values.' }

  revalidatePath('/admin', 'layout')
  revalidatePath('/')
  revalidatePath('/customer/facilities/book')
  return { saved, message: 'Settings saved.' }
}
