import { Prisma } from '@/generated/prisma/client'
import { customerDb } from '@/lib/customer/db'
import { normalizePublicAddress, publicSettingsDefaults, settingsSections, type SettingsSection, type SettingsSnapshot, type SettingsValues } from './settings-fields'

type PublicRow = { [K in keyof SettingsValues]: string | null }
const missingRevision = 'uninitialized'

function effectiveSettings(row: PublicRow | null): SettingsValues {
  return {
    publicName: row?.publicName ?? publicSettingsDefaults.publicName,
    publicDescription: row?.publicDescription ?? publicSettingsDefaults.publicDescription,
    publicAddress: normalizePublicAddress(row?.publicAddress ?? publicSettingsDefaults.publicAddress),
    contactPhone: row?.contactPhone ?? publicSettingsDefaults.contactPhone,
    contactEmail: row?.contactEmail ?? publicSettingsDefaults.contactEmail,
    bookingPolicyText: row?.bookingPolicyText ?? publicSettingsDefaults.bookingPolicyText,
  }
}

export async function readPublicSettings() {
  if (!process.env.DATABASE_URL) return publicSettingsDefaults
  try {
    const row = await customerDb().resortSettings.findUnique({
      where: { id: 1 },
      select: {
        publicName: true, publicDescription: true, publicAddress: true,
        contactPhone: true, contactEmail: true, bookingPolicyText: true,
      },
    })
    return effectiveSettings(row)
  } catch {
    console.error('Public resort settings are unavailable')
    return publicSettingsDefaults
  }
}

export async function readSettings(): Promise<SettingsSnapshot> {
  // A PostgreSQL timestamp has greater precision than a JavaScript Date.
  const [row] = await customerDb().$queryRaw<(PublicRow & { revision: string })[]>`
    SELECT public_name AS "publicName", public_description AS "publicDescription",
      public_address AS "publicAddress", contact_phone AS "contactPhone",
      contact_email AS "contactEmail", booking_policy_text AS "bookingPolicyText",
      updated_at::text AS revision
    FROM public.tblresort_settings WHERE id = 1
  `
  return { values: effectiveSettings(row ?? null), revision: row?.revision ?? missingRevision }
}

export async function saveSettings(actorId: bigint, revision: string, section: SettingsSection, changes: Partial<SettingsValues>): Promise<SettingsSnapshot | null> {
  const current = await readSettings()
  if (current.revision !== revision) return null
  const values = { ...current.values }
  for (const key of settingsSections[section]) values[key] = changes[key] ?? values[key]

  return customerDb().$transaction(async tx => {
    await tx.$queryRaw`SELECT 1 FROM public.angeland_require_admin(${actorId})`
    if (settingsSections[section].every(key => current.values[key] === values[key])) return current
    if (revision === missingRevision) {
      const { count } = await tx.resortSettings.createMany({
        data: { ...values, id: 1, updatedBy: actorId },
        skipDuplicates: true,
      })
      if (!count) return null
      const [created] = await tx.$queryRaw<{ revision: string }[]>`
        SELECT updated_at::text AS revision FROM public.tblresort_settings WHERE id = 1
      `
      return { values, revision: created.revision }
    }
    const fields = section === 'general' ? Prisma.sql`
        public_name = ${values.publicName}, public_description = ${values.publicDescription},
        public_address = ${values.publicAddress}, contact_phone = ${values.contactPhone},
        contact_email = ${values.contactEmail}` : Prisma.sql`booking_policy_text = ${values.bookingPolicyText}`
    const [updated] = await tx.$queryRaw<{ revision: string }[]>`
      UPDATE public.tblresort_settings SET ${fields},
        updated_at = GREATEST(clock_timestamp(), updated_at + interval '1 microsecond'), updated_by = ${actorId}
      WHERE id = 1 AND updated_at::text = ${revision}
      RETURNING updated_at::text AS revision
    `
    return updated ? { values, revision: updated.revision } : null
  })
}
