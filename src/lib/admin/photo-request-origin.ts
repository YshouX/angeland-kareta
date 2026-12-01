export function isSameOriginPhotoRequest(request: Request): boolean {
  const host = request.headers.get('host')
  const origin = request.headers.get('origin')
  const site = request.headers.get('sec-fetch-site')
  if (!host || !origin || (site && site !== 'same-origin')) return false

  // A self-hosted Next.js request URL can use the configured server hostname.
  const { protocol } = new URL(request.url)
  return origin === `${protocol}//${host.toLowerCase()}`
}
