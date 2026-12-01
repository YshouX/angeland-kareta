'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useOptimistic, useRef, useState, useTransition } from 'react'

export function useReservationFilters<T extends { q: string; page: number }>(filters: T, url: (filters: T) => string) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [choices, select] = useOptimistic(filters)
  const [draft, setDraft] = useState<string | null>(null)
  const [queued, setQueued] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const search = draft ?? filters.q

  if (draft !== null && !queued && !pending) setDraft(null)

  useEffect(() => {
    function cancelSearch() {
      clearTimeout(timer.current)
      setQueued(false)
      setDraft(null)
    }
    window.addEventListener('popstate', cancelSearch)
    return () => {
      clearTimeout(timer.current)
      window.removeEventListener('popstate', cancelSearch)
    }
  }, [])

  function apply(changes: Partial<T>, text = search) {
    clearTimeout(timer.current)
    setQueued(false)
    const next = { ...choices, q: text.trim(), ...changes, page: 1 }
    const href = url(next)
    if (!pending && href === url(filters)) return
    startTransition(() => {
      select(next)
      router.replace(href, { scroll: false })
    })
  }

  function scheduleSearch(text: string) {
    clearTimeout(timer.current)
    setDraft(text)
    setQueued(true)
    timer.current = setTimeout(() => apply({}, text), 300)
  }

  function clearSearch(changes: Partial<T> = {}) {
    setDraft('')
    apply(changes, '')
  }

  return { choices, pending, updating: pending || queued, search, apply, scheduleSearch, clearSearch }
}
