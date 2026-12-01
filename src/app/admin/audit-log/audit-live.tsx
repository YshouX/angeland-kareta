'use client'

import { useEffect, useEffectEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowUp, Radio } from 'lucide-react'

export function AuditLive({ page, blocker, latest }: { page: number; blocker: boolean; latest: string }) {
  const router = useRouter()
  const [available, setAvailable] = useState(false)
  const receive = useEffectEvent(() => {
    if (page === 1 && !blocker && window.scrollY < 64) {
      setAvailable(false)
      router.refresh()
    } else setAvailable(true)
  })
  useEffect(() => {
    const source = new EventSource('/api/admin/audit-log/events')
    let opened = false
    let dirty = false
    let timer: ReturnType<typeof setTimeout> | undefined
    function flush() {
      if (!dirty || document.hidden) return
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (!document.hidden) { dirty = false; receive() }
      }, 200)
    }
    function activity() { dirty = true; flush() }
    source.addEventListener('activity', activity)
    source.addEventListener('open', () => { if (opened) activity(); opened = true })
    document.addEventListener('visibilitychange', flush)
    return () => {
      source.close()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', flush)
    }
  }, [])
  if (!available) return null
  return <div className="fixed right-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center justify-between gap-x-4 rounded-field border border-line bg-sage px-4 py-1 text-sm font-semibold text-forest shadow-dialog sm:right-6">
    <p role="status" className="flex items-center gap-2"><Radio size={16} aria-hidden="true" /> New activity available</p>
    <button type="button" className="admin-text-action min-h-11!" disabled={blocker} onClick={() => {
      setAvailable(false)
      if (page > 1) router.push(latest)
      else { router.refresh(); document.getElementById('audit-results-title')?.focus() }
    }}>View latest <ArrowUp size={15} aria-hidden="true" /></button>
  </div>
}
