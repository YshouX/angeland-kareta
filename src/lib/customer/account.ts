import { customerDb } from './db'
import { passwordProvider } from './identity'
import { profileFields, profileName, validateProfile, type Profile, type ProfileErrors } from './profile'
import { customerOriginCodePrefix } from './origin-locations'

type ProfileOwner = { customerId: string; userId: string }
export type ProfileSaveState = { errors?: ProfileErrors; error?: string }

function ownedProfile(owner: ProfileOwner) {
  return { id: BigInt(owner.customerId), userId: BigInt(owner.userId) }
}

export async function loadCustomerAccount(owner: ProfileOwner) {
  const account = await customerDb().customer.findFirst({
    where: ownedProfile(owner),
    select: {
      firstName: true, middleName: true, lastName: true, suffix: true, contactNumber: true, dateOfBirth: true, originLocationId: true,
      originLocation: { select: { cityMunicipality: true, province: true } },
      user: {
        select: {
          email: true, emailVerified: true,
          authAccounts: {
            where: { OR: [{ provider: 'google' }, { provider: passwordProvider, passwordHash: { not: null } }] },
            select: { provider: true },
          },
        },
      },
    },
  })
  if (!account?.user) return null

  const profile: Profile = {
    firstName: account.firstName, middleName: account.middleName ?? '', lastName: account.lastName, suffix: account.suffix ?? '',
    contactNumber: account.contactNumber ?? '', dateOfBirth: account.dateOfBirth?.toISOString().slice(0, 10) ?? '',
    originLocation: String(account.originLocationId),
  }
  const origin = [account.originLocation.cityMunicipality, account.originLocation.province].filter(part => part.trim()).join(', ')
  const providers = new Set(account.user.authAccounts.map(account => account.provider))
  return {
    profile, origin, email: account.user.email, emailVerified: account.user.emailVerified,
    password: providers.has(passwordProvider), google: providers.has('google'),
  }
}

export async function saveCustomerProfile(owner: ProfileOwner, input: unknown): Promise<ProfileSaveState | { saved: true }> {
  const { profile, errors } = validateProfile(input)
  if (Object.keys(errors).length) return { errors }
  const where = ownedProfile(owner)
  const originLocationId = BigInt(profile.originLocation)

  return customerDb().$transaction(async db => {
    const [locked] = await db.$queryRaw<{ id: bigint }[]>`SELECT id FROM public.tblcustomers
      WHERE id = ${where.id} AND user_id = ${where.userId} FOR UPDATE`
    if (!locked) return { error: 'Your profile is unavailable. Sign in again and try again.' }
    const current = await db.customer.findUniqueOrThrow({ where: { id: locked.id }, select: {
      firstName: true, middleName: true, lastName: true, suffix: true, contactNumber: true, dateOfBirth: true, originLocationId: true,
    } })
    if (originLocationId !== current.originLocationId) {
      const origin = await db.location.findFirst({
        where: { id: originLocationId, locationCode: { startsWith: customerOriginCodePrefix } }, select: { id: true },
      })
      if (!origin) return { errors: { originLocation: 'Select an available city or municipality.' } }
    }
    const previous: Profile = { ...current, middleName: current.middleName ?? '', suffix: current.suffix ?? '', contactNumber: current.contactNumber ?? '',
      dateOfBirth: current.dateOfBirth?.toISOString().slice(0,10) ?? '', originLocation: String(current.originLocationId) }
    const fields = profileFields.filter(key => previous[key] !== profile[key])
    if (!fields.length) return { saved: true }
    const updatedAt = new Date()
    const { count } = await db.customer.updateMany({
      where,
      data: {
        firstName: profile.firstName, middleName: profile.middleName || null, lastName: profile.lastName, suffix: profile.suffix || null,
        contactNumber: profile.contactNumber, dateOfBirth: new Date(profile.dateOfBirth + 'T00:00:00Z'), originLocationId, updatedAt,
      },
    })
    if (!count) return { error: 'Your profile is unavailable. Sign in again and try again.' }
    await db.user.update({
      where: { id: where.userId }, data: { displayName: profileName(profile), updatedAt }, select: { id: true },
    })
    await db.auditLog.createMany({ data: { userId: where.userId, action: 'customer_profile_updated',
      entityName: 'tblcustomers', recordId: owner.customerId, details: { fields } } })
    return { saved: true }
  })
}
