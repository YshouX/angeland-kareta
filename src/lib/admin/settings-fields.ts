export const settingsFields = {
  publicName: { label: 'Resort name', maxLength: 120 },
  publicDescription: { label: 'Resort description', maxLength: 500 },
  publicAddress: { label: 'Contact address', maxLength: 350 },
  contactPhone: { label: 'Contact phone', maxLength: 30 },
  contactEmail: { label: 'Contact email', maxLength: 320 },
  bookingPolicyText: { label: 'Public booking policy', maxLength: 2000 },
} as const

export type SettingsField = keyof typeof settingsFields
export type SettingsValues = Record<SettingsField, string>
export type SettingsErrors = Partial<Record<SettingsField, string>>
export type SettingsSnapshot = { values: SettingsValues; revision: string }
export type SettingsResult = { message?: string; errors?: SettingsErrors; saved?: SettingsSnapshot }

export const settingsSections = {
  general: ['publicName', 'publicDescription', 'publicAddress', 'contactPhone', 'contactEmail'],
  reservations: ['bookingPolicyText'],
} as const satisfies Record<string, readonly SettingsField[]>

export type SettingsSection = keyof typeof settingsSections

export function normalizePublicAddress(address: string) {
  // Some imported addresses already contain this misdecoded UTF-8 sequence.
  return address.replaceAll('Do\u00c3\u00b1a', 'Doña')
}

export const publicSettingsDefaults: SettingsValues = {
  publicName: 'Angeland Kareta Falls Nature Park',
  publicDescription: '',
  publicAddress: 'Sitio Matilig-tilig, Barangay Camachile,\nDoña Remedios Trinidad, Bulacan',
  contactPhone: '0917-152-1126',
  contactEmail: 'Angeland.0111@gmail.com',
  bookingPolicyText: '',
}

export function validateSettings(form: FormData, section: SettingsSection) {
  const values: Partial<SettingsValues> = {}
  const errors: SettingsErrors = {}
  for (const key of settingsSections[section]) {
    const input = form.get(key)
    if (typeof input !== 'string' || input.length > settingsFields[key].maxLength || /\p{Cc}/u.test(input.replace(/[\r\n\t]/g, ''))) {
      errors[key] = `Enter up to ${settingsFields[key].maxLength} characters.`
      continue
    }
    const value = input.replace(/\r\n?/g, '\n').trim()
    values[key] = key === 'publicAddress' ? normalizePublicAddress(value) : value
  }
  if (section === 'general' && !errors.publicName && (!values.publicName || /[\n\t]/.test(values.publicName))) {
    errors.publicName = 'Enter a resort name on one line.'
  }
  const phoneDigits = values.contactPhone?.replace(/\D/g, '').length ?? 0
  if (values.contactPhone &&
    (!/^\+?[\d(). -]+$/.test(values.contactPhone) || phoneDigits < 7 || phoneDigits > 15)) {
    errors.contactPhone = 'Enter a phone number with 7 to 15 digits.'
  }
  if (!errors.contactEmail && values.contactEmail && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(values.contactEmail)) {
    errors.contactEmail = 'Enter a valid email address.'
  }
  return { values, errors }
}
