'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'

export function PublicWebsiteUpdates({ adminWorkspace = false }: { adminWorkspace?: boolean }) {
  const router = useRouter()
  const path = usePathname()
  const sharedStream = adminWorkspace && (path === '/admin/reservations' || path === '/admin/reservation-requests' || path === '/admin/availability')
  useEffect(() => {
    if (sharedStream) return
    const stream = new EventSource('/api/public/website-events')
    let opened = false
    let dirty = false
    let timer: ReturnType<typeof setTimeout> | undefined
    function refresh() {
      if (document.hidden || !dirty) return
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (!document.hidden) {
          dirty = false
          router.refresh()
        }
      }, 150)
    }
    function markChanged() { dirty = true; refresh() }
    stream.addEventListener('published', markChanged)
    stream.addEventListener('open', () => { if (opened) markChanged(); opened = true })
    document.addEventListener('visibilitychange', refresh)
    return () => {
      stream.close()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [router, sharedStream])
  return null
}
