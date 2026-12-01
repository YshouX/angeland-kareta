'use client'

import { forwardRef, type ReactNode } from 'react'
import { Popover, Tooltip } from 'radix-ui'

export const UnavailableAction = forwardRef<HTMLButtonElement, {
  label: string; children: ReactNode; className?: string; tooltip?: boolean; explanation?: string;
}>(function UnavailableAction({ label, children, className, tooltip, explanation }, ref) {
  const button = <Popover.Trigger ref={ref} className={className ?? 'admin-button'} aria-label={label}>{children}</Popover.Trigger>
  return <Popover.Root>
    {tooltip !== undefined ? <Tooltip.Root><Tooltip.Trigger asChild>{button}</Tooltip.Trigger>{tooltip && <Tooltip.Portal>
      <Tooltip.Content className="admin-tooltip" side="right" sideOffset={8}>{label}<Tooltip.Arrow /></Tooltip.Content>
    </Tooltip.Portal>}</Tooltip.Root> : button}
    <Popover.Portal><Popover.Content className="admin-floating admin-unavailable" align="end" side={className === 'admin-nav-item' ? 'right' : 'bottom'} sideOffset={8} collisionPadding={12} aria-label={label}>
      <strong>{label}</strong><p>{explanation ?? 'This workflow is unavailable in the current project.'}</p>
    </Popover.Content></Popover.Portal>
  </Popover.Root>
})
