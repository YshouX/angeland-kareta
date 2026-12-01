export function publicMediaBase() {
  if (!process.env.PUBLIC_MEDIA_BASE_URL) return null
  try {
    const url = new URL(process.env.PUBLIC_MEDIA_BASE_URL)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) return null
    url.pathname = url.pathname.replace(/\/?$/, '/')
    return url
  } catch {
    return null
  }
}
