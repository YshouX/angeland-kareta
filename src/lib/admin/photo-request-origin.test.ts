import { expect, it } from 'vitest'
import { isSameOriginPhotoRequest } from './photo-request-origin'

it.each(['localhost:3000', '127.0.0.1:3000', 'resort.example:3000', '[::1]:3000'])(
  'accepts a same-origin photo request to %s',
  host => {
    const request = new Request('http://localhost:3000/api/admin/photos', {
      headers: { host, origin: `http://${host}`, 'sec-fetch-site': 'same-origin' },
    })
    expect(isSameOriginPhotoRequest(request)).toBe(true)
  },
)

it('accepts an HTTPS request with the public host', () => {
  const request = new Request('https://localhost:3000/api/admin/photos', {
    headers: { host: 'resort.example', origin: 'https://resort.example' },
  })
  expect(isSameOriginPhotoRequest(request)).toBe(true)
})

it.each<HeadersInit>([
  { host: '127.0.0.1:3000' },
  { origin: 'http://localhost:3000' },
  { host: '127.0.0.1:3000', origin: 'null' },
  { host: '127.0.0.1:3000', origin: 'http://localhost:3000' },
  { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3001' },
  { host: '127.0.0.1:3000', origin: 'https://127.0.0.1:3000' },
  { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000', 'sec-fetch-site': 'cross-site' },
])('rejects photo requests with mismatched or missing origin information (%j)', headers => {
  const request = new Request('http://localhost:3000/api/admin/photos', { headers })
  expect(isSameOriginPhotoRequest(request)).toBe(false)
})
