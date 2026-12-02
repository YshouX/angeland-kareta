'use client'

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { normalizeLocationSearch, searchOriginLocations, type LocationOption } from '@/lib/customer/origin-locations'

type Catalog = { status: 'idle' | 'loading' | 'failed' } | { status: 'ready'; locations: LocationOption[] }

let catalogRequest: { expires: number; result: Promise<LocationOption[]> } | undefined

function requestCatalog() {
  if (!catalogRequest || Date.now() >= catalogRequest.expires) {
    const result = fetch('/api/customer/origin-locations').then(async response => {
      if (!response.ok) throw new Error('Location search is unavailable')
      return await response.json() as LocationOption[]
    }).catch(error => {
      catalogRequest = undefined
      throw error
    })
    catalogRequest = { expires: Date.now() + 300_000, result }
  }
  return catalogRequest.result
}

export function OriginLocationCombobox({ id, value, onChange, initialLabel = '', error, inputClassName, labelClassName, showRequired }: {
  id: string; value: string; onChange: (value: string) => void; initialLabel?: string; error?: string
  inputClassName: string; labelClassName: string; showRequired?: boolean
}) {
  const [query, setQuery] = useState(initialLabel)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [catalog, setCatalog] = useState<Catalog>({ status: 'idle' })
  const input = useRef<HTMLInputElement>(null)
  const panel = useRef<HTMLUListElement>(null)
  const listId = id + '-options'
  const canSearch = !value && normalizeLocationSearch(query).length >= 2
  const matches = canSearch && catalog.status === 'ready' ? searchOriginLocations(catalog.locations, query) : []
  const expanded = open && matches.length > 0

  useEffect(() => {
    if (expanded && active >= 0) panel.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [active, expanded])

  async function load() {
    setCatalog({ status: 'loading' })
    try {
      setCatalog({ status: 'ready', locations: await requestCatalog() })
    } catch {
      setCatalog({ status: 'failed' })
    }
  }

  function close() {
    setOpen(false)
    setActive(-1)
  }

  function select(location: LocationOption) {
    setQuery(location.label)
    onChange(location.id)
    close()
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      close()
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && matches.length) {
      event.preventDefault()
      setOpen(true)
      const down = event.key === 'ArrowDown'
      setActive(current => current < 0
        ? (down ? 0 : matches.length - 1)
        : (current + (down ? 1 : -1) + matches.length) % matches.length)
    } else if (event.key === 'Enter' && open && !value) {
      event.preventDefault()
      if (expanded && active >= 0) select(matches[active])
    }
  }

  return <div className="min-w-0">
    <label htmlFor={id} className={labelClassName}>City or municipality
      {showRequired && <span className="ml-1 text-error" aria-hidden="true">*</span>}
    </label>
    <Input ref={input} id={id} type="text" role="combobox" autoComplete="off" spellCheck={false}
      aria-autocomplete="list" aria-required="true" aria-expanded={expanded}
      aria-controls={expanded ? listId : undefined}
      aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
      aria-invalid={error ? true : undefined} aria-describedby={error ? id + '-error' : undefined}
      className={inputClassName} value={query} placeholder="Search by name"
      onFocus={() => setOpen(!value)} onBlur={close} onKeyDown={onKeyDown}
      onChange={event => {
        const text = event.target.value
        setQuery(text)
        if (value) onChange('')
        setActive(-1)
        setOpen(true)
        const refresh = catalog.status === 'ready' && (!catalogRequest || Date.now() >= catalogRequest.expires)
        if ((catalog.status === 'idle' || refresh) && normalizeLocationSearch(text).length >= 2) void load()
      }} />
    <input name="originLocation" type="hidden" value={value} />
    {catalog.status === 'failed' && !value && <div className="mt-1 flex flex-wrap items-center gap-x-2">
      <p role="status" className="text-sm text-error">Location search is unavailable.</p>
      <Button type="button" variant="ghost" onClick={() => { input.current?.focus(); void load() }}>Try again</Button>
    </div>}
    {open && !value && catalog.status !== 'failed' && <div className="mt-1">
      {!canSearch && <p className="text-sm text-muted">Type at least two letters to search.</p>}
      {canSearch && catalog.status === 'loading' && <div className="grid gap-2 rounded-control border border-line p-2">
        <span role="status" className="sr-only">Loading locations</span>
        <Skeleton className="h-7 w-4/5" /><Skeleton className="h-7 w-3/5" />
      </div>}
      {canSearch && catalog.status === 'ready' && !matches.length &&
        <p role="status" className="text-sm text-muted">No matching cities or municipalities.</p>}
      {expanded && <ul ref={panel} id={listId} role="listbox" aria-label="Matching cities and municipalities"
        className="max-h-[min(12rem,35dvh)] overflow-y-auto overscroll-contain rounded-control border border-line bg-field p-1">
        {matches.map((location, index) => <li id={`${listId}-${index}`} role="option" key={location.id}
          aria-selected={index === active} onMouseDown={event => event.preventDefault()} onClick={() => select(location)}
          className="flex min-h-11 cursor-pointer items-center rounded-control px-3 py-2 text-sm break-words text-ink hover:bg-sage aria-selected:bg-sage">
          {location.label}
        </li>)}
      </ul>}
    </div>}
    {error && <p id={id + '-error'} className="mt-1 text-sm text-error">{error}</p>}
  </div>
}
