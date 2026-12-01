'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

export function LiveRefresh({ url, event, reservations = false }: { url: string; event: string; reservations?: boolean }) {
  const router = useRouter()
  useEffect(() => {
    const source = new EventSource(url)
    let opened = false
    let changed = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const paused = () => reservations && Boolean(document.querySelector('[data-reservations-pause="true"]'))
    const observer = new MutationObserver(() => { if (!paused()) refresh() })
    function refresh() {
      if (!changed || document.hidden || timer) return
      if (paused()) {
        observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-reservations-pause'] })
        return
      }
      observer.disconnect()
      timer = setTimeout(() => {
        timer = undefined
        if (document.hidden || paused()) { refresh(); return }
        changed = false
        router.refresh()
      }, 180)
    }
    function update() { changed = true; refresh() }
    source.addEventListener(event, update)
    if (reservations) {
      source.addEventListener('ready', update)
      source.addEventListener('published', update)
    }
    else source.addEventListener('open', () => { if (opened) update(); opened = true })
    document.addEventListener('visibilitychange', refresh)
    return () => {
      source.close()
      observer.disconnect()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [event, reservations, router, url])
  return null
}
