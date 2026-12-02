import type { PoolClient } from 'pg'
import { manilaDate, validDate } from '@/lib/admin/report-filters'
import { customerDb } from './db'
import { customerOriginCodePrefix, type LocationOption } from './origin-locations'

export type { LocationOption } from './origin-locations'

export const profileFields = ['firstName','middleName','lastName','suffix','contactNumber','dateOfBirth','originLocation'] as const
export type ProfileFields = typeof profileFields[number]
export type Profile = Record<ProfileFields, string>
export type ProfileErrors = Partial<Record<ProfileFields, string>>

export function validateProfile(input: unknown, { optionalBirthDate = false } = {}) {
  const form = input && typeof input === 'object' ? input as Record<string, unknown> : {}
  const value = (key: ProfileFields) => typeof form[key] === 'string' ? form[key].trim() : ''
  const profile = Object.fromEntries(profileFields.map(key => [key,value(key)])) as Profile
  const { firstName, lastName, contactNumber, dateOfBirth, originLocation } = profile
  const errors: ProfileErrors = {}
  for (const key of ['firstName','middleName','lastName','suffix'] as const) {
    const limit = key === 'suffix' ? 30 : 100
    if (profile[key].length > limit) errors[key] = `Use ${limit} characters or fewer.`
    else if (profile[key].includes('\0')) errors[key] = 'Remove unsupported characters.'
  }
  if (!firstName) errors.firstName = 'Enter your first name.'
  if (!lastName) errors.lastName = 'Enter your last name.'
  if (!contactNumber) errors.contactNumber = 'Enter your contact number.'
  else if (!/^[+\d().\s-]{7,30}$/.test(contactNumber) || contactNumber.replace(/\D/g,'').length < 7) {
    errors.contactNumber = 'Enter a valid contact number.'
  }
  if (!dateOfBirth && !optionalBirthDate) errors.dateOfBirth = 'Enter your date of birth.'
  else if (dateOfBirth && (!validDate(dateOfBirth) || dateOfBirth > manilaDate())) errors.dateOfBirth = 'Enter a valid date of birth.'
  if (!/^[1-9]\d{0,18}$/.test(originLocation) || BigInt(originLocation) > BigInt('9223372036854775807')) {
    errors.originLocation = 'Select your city or municipality.'
  }
  return { profile, errors }
}

export function parseProfile(input: unknown) {
  const { profile, errors } = validateProfile(input)
  return Object.keys(errors).length ? null : profile
}

export async function listLocations(): Promise<LocationOption[]> {
  if (!process.env.DATABASE_URL) return []
  const rows = await customerDb().location.findMany({ select: { id:true, cityMunicipality:true, province:true }, orderBy: [{ province:'asc' }, {cityMunicipality:'asc'}, {id:'asc'}] })
  return rows.filter(row => row.cityMunicipality.trim() && row.province.trim()).map(row => ({ id:row.id.toString(), label:row.cityMunicipality + ', ' + row.province }))
}

export const profileName = (profile: Profile) => [profile.firstName,profile.middleName,profile.lastName,profile.suffix].filter(Boolean).join(' ').slice(0,200)

export class CustomerOriginUnavailable extends Error {}

export async function insertProfile(client: PoolClient, userId: string, profile: Profile) {
  const result = await client.query(`
    INSERT INTO public.tblcustomers (user_id,first_name,middle_name,last_name,suffix,contact_number,date_of_birth,origin_location_id)
    SELECT $1,$2,$3,$4,$5,$6,$7,l.id FROM public.tbllocations l
    WHERE l.id=$8 AND starts_with(l.location_code, $9)
    ON CONFLICT (user_id) DO NOTHING
  `, [userId,profile.firstName,profile.middleName || null,profile.lastName,profile.suffix || null,profile.contactNumber,profile.dateOfBirth,profile.originLocation,customerOriginCodePrefix])
  if (!result.rowCount) throw new CustomerOriginUnavailable()
}
