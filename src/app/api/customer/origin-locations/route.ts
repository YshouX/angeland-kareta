import { listCustomerOriginLocations } from '@/lib/customer/origin-catalog'

export async function GET() {
  try {
    return Response.json(await listCustomerOriginLocations(), {
      headers: { 'Cache-Control': 'public, max-age=300, s-maxage=300' },
    })
  } catch {
    return Response.json({ error: 'Location search is unavailable.' }, {
      status: 503, headers: { 'Cache-Control': 'no-store' },
    })
  }
}
