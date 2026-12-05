import { isIP } from 'node:net'
import { headers } from 'next/headers'

export async function authCallerNetwork() {
  if (process.env.VERCEL !== '1') return 'local'

  // Vercel supplies this header at its edge. Ignore client-controlled forwarding headers.
  const address = (await headers()).get('x-vercel-forwarded-for') ?? ''
  if (isIP(address) === 4) return address
  if (address.includes('%') || isIP(address) !== 6) return null

  const canonical = new URL(`http://[${address}]/`).hostname.slice(1, -1)
  if (canonical.startsWith('::ffff:')) {
    const [high, low] = canonical.slice(7).split(':').map(part => Number.parseInt(part, 16))
    return [high >> 8, high & 255, low >> 8, low & 255].join('.')
  }
  const [leading, trailing] = canonical.split('::')
  const prefix = leading ? leading.split(':') : []
  if (trailing !== undefined) {
    const suffix = trailing ? trailing.split(':') : []
    prefix.push(...Array<string>(8 - prefix.length - suffix.length).fill('0'), ...suffix)
  }
  return prefix.slice(0, 4).join(':') + '::/64'
}
