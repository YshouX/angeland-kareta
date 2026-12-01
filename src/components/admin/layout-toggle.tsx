'use client'

import { useState } from 'react'
import { LayoutGrid, List } from 'lucide-react'
import { Tooltip } from 'radix-ui'
import { Button } from '@/components/ui/button'
import { useBrowserStorage } from '@/lib/use-browser-storage'

export type AdminLayoutView = 'list' | 'grid'
const layouts = [{ view: 'list', label: 'List view', Icon: List }, { view: 'grid', label: 'Grid view', Icon: LayoutGrid }] as const

export function useAdminLayoutView(key: string) {
  const stored = useBrowserStorage(key)
  const [override, setOverride] = useState<AdminLayoutView>()
  const view = override ?? (stored === 'grid' ? 'grid' : 'list')
  function select(next: AdminLayoutView) {
    if (view === next) return
    try {
      localStorage.setItem(key, next)
      setOverride(undefined)
      window.dispatchEvent(new StorageEvent('storage', { key }))
    } catch {
      setOverride(next)
    }
  }
  return [view, select] as const
}

export function AdminLayoutToggle({ label, view, onChange }: { label: string; view: AdminLayoutView; onChange: (view: AdminLayoutView) => void }) {
  return <div role="group" aria-label={label} className="ml-auto inline-flex shrink-0 gap-1 rounded-field border border-line bg-field p-0.5">
    {layouts.map(({ view: option, label, Icon }) => <Tooltip.Root key={option}>
      <Tooltip.Trigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={label} aria-pressed={view === option}
          className="aria-pressed:border-selected-border aria-pressed:bg-sage aria-pressed:hover:bg-sage"
          onClick={() => onChange(option)}><Icon size={20} aria-hidden="true" /></Button>
      </Tooltip.Trigger>
      <Tooltip.Portal><Tooltip.Content sideOffset={6} className="admin-tooltip">{label}</Tooltip.Content></Tooltip.Portal>
    </Tooltip.Root>)}
  </div>
}
