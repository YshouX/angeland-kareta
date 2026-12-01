import { pesos } from '@/lib/customer/balance'
import { dateTimeText, reservationStatusLabel } from '@/lib/customer/reservation-options'
import { amountInCents } from '@/lib/customer/payment-options'
import { readWebsiteCopy } from '@/lib/website-content'

export type AuditChange = { field: string; before: string; after: string }
type AuditNote = { field: string; value: string }
const hidden = 'Redacted'

export function auditText(value: string) {
  if (/\b(?:password(?:[_ ]?hash)?|api[_ -]?key|secret(?:[_ -]?key)?|access[_ -]?token|session[_ -]?token|authorization|verification[_ -]?code|reset[_ -]?token)\s*[:=]|\bbearer\s+\S+|\beyJ[A-Za-z0-9_-]+\.[\w-]+\.[\w-]+|\b(?:sk|pk)_(?:live|test)_[a-z\d]+|\bre_[a-z\d]{8,}|\b[a-f\d]{32}:[a-f\d]{128}\b|:\/\/[^\s/@]+:[^\s/@]+@/i.test(value)) return hidden
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, 2000)
}

const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value)
  ? value as Record<string, unknown> : {}
const human = (value: string) => value.replaceAll('_', ' ').replace(/(^|\s)\S/g, letter => letter.toUpperCase())
const scalar = (value: unknown): string => typeof value === 'string' ? auditText(value) : typeof value === 'number' ? String(value) :
  typeof value === 'boolean' ? value ? 'Yes' : 'No' : Array.isArray(value) && value.every(item => typeof item === 'string') ? auditText(value.join(', ')) : ''

const fields = {
  tblfacilities: { name: 'Facility name', description: 'Description', minimumCapacity: 'Minimum Pax', capacity: 'Maximum Pax',
    status: 'Operational status', type: 'Facility type', inclusions: 'Facility inclusions', resortAccess: 'Resort access' },
  tblreservations: { start: 'Visit start', end: 'Visit end', pax: 'Pax', status: 'Reservation status' },
  tblpayments: { status: 'Payment status' },
  tblmedia_placements: { display_order: 'Display order', published_alt_text: 'Description', published_asset_id: 'Published image ID',
    facility_cover: 'Facility cover' },
  tblresort_settings: { public_name: 'Resort name', public_description: 'Resort description', booking_policy_text: 'Booking policy' },
  tblstaff_roles: { role: 'Assigned role' },
  tblstaff_profiles: { role: 'Assigned role', status: 'Account status' },
  tblroles: { name: 'Role name', description: 'Role description', permissions: 'Permissions' },
} as const

const profileFields = { firstName: 'First name', middleName: 'Middle name', lastName: 'Last name', suffix: 'Suffix',
  contactNumber: 'Contact number', dateOfBirth: 'Date of birth', originLocation: 'Origin location' }

function formatValue(entity: string, key: string, value: unknown) {
  if (typeof value === 'string' && entity === 'tblreservations' && (key === 'start' || key === 'end')) {
    const time = new Date(value)
    if (Number.isFinite(+time)) return dateTimeText(time)
  }
  if (typeof value === 'string' && key === 'status') return entity === 'tblreservations' ? reservationStatusLabel(auditText(value)) : human(auditText(value))
  if (typeof value === 'number' && key === 'display_order') return String(value + 1)
  return scalar(value)
}

function pesoValue(amount: unknown) {
  const cents = amountInCents(amount)
  return cents === null ? scalar(amount) : pesos(cents)
}

export function auditDetails(action: string, entity: string, value: unknown) {
  const details = object(value)
  const previous = object(details.before)
  const updated = object(details.after)
  const changes: AuditChange[] = []
  const notes: AuditNote[] = []
  function compare(field: string, before: string, after: string) {
    if (before !== after) changes.push({ field, before, after })
  }
  function note(field: string, value: string) { if (value) notes.push({ field, value }) }

  if (Object.hasOwn(fields, entity)) for (const [key, label] of Object.entries(fields[entity as keyof typeof fields])) {
    compare(label, formatValue(entity, key, previous[key]), formatValue(entity, key, updated[key]))
  }
  if (entity === 'tblresort_settings') {
    compare('Website name', readWebsiteCopy(previous.website_copy).branding.heading, readWebsiteCopy(updated.website_copy).branding.heading)
    const beforeCopy = object(previous.website_copy)
    const afterCopy = object(updated.website_copy)
    for (const [key, label] of [['landing', 'Landing page'], ['gallery', 'Explore the Park'], ['location', 'Location & Map']]) {
      const old = object(beforeCopy[key])
      const next = object(afterCopy[key])
      compare(label + ' heading', scalar(old.heading), scalar(next.heading))
      compare(label + ' introduction', scalar(old.description), scalar(next.description))
    }
    const contact = ['public_address', 'contact_phone', 'contact_email'].filter(key => previous[key] !== updated[key])
    if (contact.length) note('Contact information', 'Updated')
  }
  if (entity === 'tblfacilities' && Array.isArray(details.rates)) for (const value of details.rates.slice(0, 8)) {
    const rate = object(value)
    const unit = scalar(rate.unit)
    if (['day_tour', 'overnight', 'add_on', 'hourly'].includes(unit)) compare(human(unit) + ' rate', pesoValue(rate.before), pesoValue(rate.after))
  }
  if (entity === 'tblmedia_placements') {
    const placement = scalar(updated.placement_type ?? previous.placement_type)
    if (['logo', 'landing_hero', 'landing_gallery', 'auth_slide', 'facility_photo', 'resort_map'].includes(placement)) note('Photo section', human(placement))
    note('Map area', scalar(updated.map_area_key ?? previous.map_area_key))
  }
  if (action === 'customer_account_enabled' || action === 'customer_account_disabled') {
    compare('Account status', human(scalar(details.previous_status)), human(scalar(details.account_status)))
  }
  if ((action === 'customer_profile_updated' || action === 'staff_profile_updated') && Array.isArray(details.fields)) {
    note('Updated fields', details.fields.flatMap(field => typeof field === 'string' && Object.hasOwn(profileFields, field)
      ? [profileFields[field as keyof typeof profileFields]] : field === 'email' && action === 'staff_profile_updated' ? ['Email address'] : []).join(', '))
  }
  if (entity === 'authentication' && (details.method === 'password' || details.method === 'google')) note('Sign-in method', details.method === 'google' ? 'Google' : 'Email and password')
  if (['approved', 'rejected', 'cancelled'].includes(scalar(details.decision))) note('Decision', human(scalar(details.decision)))
  if (['change', 'extension', 'cancellation', 'cancel'].includes(scalar(details.type))) note('Request type', human(scalar(details.type)))
  if (['reservation_rejected', 'reservation_request_reviewed', 'reservation_extension_reviewed', 'customer_account_enabled',
    'customer_account_disabled', 'payment_proof_rejected'].includes(action)) note('Reason', scalar(details.reason))
  return { changes, notes }
}
