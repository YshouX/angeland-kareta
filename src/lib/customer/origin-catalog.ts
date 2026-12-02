import { unstable_cache } from 'next/cache'
import { customerDb } from './db'
import { customerOriginCodePrefix, type LocationOption } from './origin-locations'

export const listCustomerOriginLocations = unstable_cache(async (): Promise<LocationOption[]> => {
  const rows = await customerDb().location.findMany({
    where: { locationCode: { startsWith: customerOriginCodePrefix } },
    select: { id: true, cityMunicipality: true, province: true },
    orderBy: [{ cityMunicipality: 'asc' }, { province: 'asc' }],
  })
  if (!rows.length) throw new Error('Customer origin catalog is unavailable')
  return rows.map(row => ({ id: String(row.id), label: `${row.cityMunicipality}, ${row.province}` }))
}, ['customer-origin-catalog'], { revalidate: 3600 })
