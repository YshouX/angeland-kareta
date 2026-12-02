'use client'

import { useEffect, useRef, useTransition } from 'react'
import { useRouter } from 'next/navigation'

export function LiveRefresh({ url, event, reservations = false, catchUp = false }: {
  url: string; event: string; reservations?: boolean; catchUp?: boolean
}) {
  const router = useRouter()
  const [refreshing, startTransition] = useTransition()
  const inFlight = useRef(false)
  const resume = useRef<() => void>(undefined)

  useEffect(() => {
    if (refreshing) return
    inFlight.current = false
    resume.current?.()
  }, [refreshing])
  useEffect(() => {
    const source = new EventSource(url)
    let opened = false
    let listening = false
    let changed = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const paused = () => reservations && Boolean(document.querySelector('[data-reservations-pause="true"]'))
    const observer = new MutationObserver(() => { if (!paused()) refresh() })
    function refresh() {
      if (!changed || document.hidden || timer || inFlight.current) return
      if (paused()) {
        observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-reservations-pause'] })
        return
      }
      observer.disconnect()
      timer = setTimeout(() => {
        timer = undefined
        if (document.hidden || paused() || inFlight.current) { refresh(); return }
        changed = false
        inFlight.current = true
        startTransition(() => router.refresh())
      }, 180)
    }
    function update() { changed = true; refresh() }
    source.addEventListener(event, update)
    if (reservations) {
      source.addEventListener('ready', update)
      source.addEventListener('published', update)
    }
    else if (catchUp) {
      source.addEventListener('ready', () => { listening = true; update() })
      source.addEventListener('error', () => { listening = false })
    } else source.addEventListener('open', () => { if (opened) update(); opened = true })
    const fallback = catchUp ? setInterval(() => { if (!listening && !document.hidden) update() }, 30_000) : undefined
    function visible() {
      if (catchUp && !listening && !document.hidden) update()
      else refresh()
    }
    resume.current = refresh
    document.addEventListener('visibilitychange', visible)
    return () => {
      source.close()
      observer.disconnect()
      clearTimeout(timer)
      clearInterval(fallback)
      resume.current = undefined
      document.removeEventListener('visibilitychange', visible)
    }
  }, [catchUp, event, reservations, router, startTransition, url])
  return null
}
