'use client'

import { useContext, useSyncExternalStore, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import {
  Calendar, ChartNoAxesColumnIncreasing, ChevronRight, Globe, History, House, LayoutDashboard,
  LogOut, Menu, Settings, UserCog, Users, Wallet, X,
} from 'lucide-react'
import { Dialog, DropdownMenu, Tooltip } from 'radix-ui'
import { BrandLogo } from '@/components/shared/brand-logo'
import { useTabletLayout } from '@/lib/use-tablet-layout'
import { logoutAdministrator, logoutStaff } from '@/app/admin/actions'
import type { AdminBranding } from '@/lib/admin/branding'
import { staffPermissions, staffLanding, type StaffPermission } from '@/lib/admin/staff-permissions'
import { UnavailableAction } from './unavailable-action'
import { LogoutConfirmation } from '@/components/shared/logout-confirmation'
import { AdminNavigationGuard } from './navigation-guard'
import { StaffUpdates } from './staff-updates'
import { AdminNotifications } from './admin-notifications'

type WorkspaceBranding = AdminBranding & { websiteName: string }

const navigation = [
  { label: 'Operations', items: [['Reservations', Calendar], ['Payments', Wallet], ['Customers', Users]] },
  { label: 'Resort', items: [['Facilities', House], ['Website', Globe]] },
  { label: 'Insights', items: [['Analytics & Reports', ChartNoAxesColumnIncreasing]] },
  { label: 'Administration', items: [['Staff Management', UserCog], ['Audit Log', History], ['Settings', Settings]] },
] as const

const adminTitles: Record<string, string> = {
  account: 'Account Settings',
  reservations: 'Reservations',
  'reservation-requests': 'Reservations',
  availability: 'Reservations',
  payments: 'Payments',
  'payment-reviews': 'Payments',
  customers: 'Customers',
  facilities: 'Facilities',
  website: 'Website',
  analytics: 'Analytics & Reports',
  reports: 'Analytics & Reports',
  'staff-management': 'Staff Management',
  'staff-home': 'Staff workspace',
  'audit-log': 'Audit Log',
  settings: 'Settings',
}

const preference = 'reserba-admin-sidebar-collapsed'
const subscribe = (listener: () => void) => {
  window.addEventListener('storage', listener)
  window.addEventListener(preference, listener)
  return () => {
    window.removeEventListener('storage', listener)
    window.removeEventListener(preference, listener)
  }
}
const readPreference = () => {
  try { return localStorage.getItem(preference) === 'true' } catch { return false }
}
const expandedDefault = () => false

function WithTooltip({ text, enabled, children }: { text: string; enabled: boolean; children: ReactNode }) {
  return <Tooltip.Root><Tooltip.Trigger asChild>{children}</Tooltip.Trigger>{enabled && <Tooltip.Portal>
    <Tooltip.Content className="admin-tooltip" side="right" sideOffset={8}>{text}<Tooltip.Arrow /></Tooltip.Content>
  </Tooltip.Portal>}</Tooltip.Root>
}

function Sidebar({ collapsed, tablet, toggle, mobile, close, branding, onSidebarLogoutClick, grants }: {
  collapsed?: boolean; tablet?: boolean; toggle?: () => void; mobile?: boolean; close?: () => void; branding: WorkspaceBranding
  onSidebarLogoutClick: (trigger: HTMLElement) => void
  grants?: StaffPermission[]
}) {
  const pathname = usePathname()
  const navigationGuard = useContext(AdminNavigationGuard)
  const onNavigate = (href: string) => (event: { preventDefault: () => void }) => {
    if (navigationGuard?.current?.(href)) event.preventDefault()
  }
  const query = useSearchParams().toString()
  const active = pathname === '/admin'
  const dashboardHref = grants ? staffLanding(grants) : query && pathname !== '/admin/analytics' ? '/admin?' + query : '/admin'
  const allowed = (label: string) => !grants || staffPermissions.some(section => section.module === label && grants.includes(section.view))
  const showDashboard = allowed('Dashboard')
  const groups = navigation
    .map(group => ({ ...group, items: group.items.filter(([label]) => allowed(label)) }))
    .filter(group => group.items.length > 0)
  const hasNavigation = showDashboard || groups.length > 0
  const parkName = branding.parkName?.replace(/^Angeland\s+/i, '') || 'Kareta Falls Nature Park'
  const logo = <BrandLogo src={branding.logoSrc} />
  const brand = <>{logo}<span className="admin-brand-text sidebar-label"><strong title={branding.websiteName}>{branding.websiteName}</strong><small title={parkName}>{parkName}</small></span></>
  return <>
    {mobile ? <div className="admin-mobile-brand"><div className="admin-brand">{brand}</div>
      <Dialog.Close className="admin-nav-item admin-drawer-close" aria-label="Close navigation"><X size={20} /></Dialog.Close>
    </div> : <>
      <button type="button" className="admin-brand admin-sidebar-toggle" onClick={toggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-expanded={!collapsed && !tablet} aria-controls={hasNavigation ? 'admin-side-navigation' : undefined}>{brand}</button>
      <Link href={dashboardHref} onNavigate={onNavigate(dashboardHref)} className="admin-brand admin-rail-brand" aria-label={grants ? 'Staff workspace' : 'Administrator dashboard'}>{logo}</Link>
    </>}
    {hasNavigation && <nav className="admin-sidebar-navigation" aria-label={grants ? 'Staff navigation' : 'Administrator navigation'} id={mobile ? undefined : 'admin-side-navigation'}>
      {showDashboard && <WithTooltip text="Dashboard" enabled={!!collapsed}>
        <Link href={dashboardHref} className="admin-nav-item" aria-label="Dashboard" aria-current={active ? 'page' : undefined} onClick={close} onNavigate={onNavigate(dashboardHref)}><LayoutDashboard /><span className="sidebar-label">Dashboard</span></Link>
      </WithTooltip>}
      {groups.map(group => <section className="admin-nav-group" key={group.label} aria-label={group.label}>
        <h2 className="sidebar-label">{group.label}</h2>
        {group.items.map(([label, Icon]) => {
          const route = label === 'Reservations' ? { href: '/admin/reservations', title: label } :
            label === 'Payments' ? { href: '/admin/payment-reviews', title: label } :
            label === 'Customers' ? { href: '/admin/customers', title: label } :
            label === 'Staff Management' ? { href: '/admin/staff-management', title: label } :
            label === 'Audit Log' ? { href: '/admin/audit-log', title: label } :
            label === 'Analytics & Reports' ? { href: '/admin/analytics', title: label } :
            label === 'Settings' ? { href: '/admin/settings', title: label } :
              label === 'Website' ? { href: '/admin/website', title: label } :
              label === 'Facilities' ? { href: '/admin/facilities', title: label } : null
          return route ? <WithTooltip key={label} text={route.title} enabled={!!collapsed}>
            <Link href={route.href} onNavigate={onNavigate(route.href)} className="admin-nav-item" aria-label={route.title}
              aria-current={pathname === route.href || pathname.startsWith(route.href + '/') ||
                (label === 'Reservations' && ['/admin/reservation-requests', '/admin/availability'].includes(pathname)) ? 'page' : undefined} onClick={close}>
              <Icon /><span className="sidebar-label">{route.title}</span>
            </Link>
          </WithTooltip> : <UnavailableAction key={label} className="admin-nav-item" label={label} tooltip={collapsed}>
            <Icon /><span className="sidebar-label">{label}</span>
          </UnavailableAction>
        })}
      </section>)}
    </nav>}
    <div className="admin-sidebar-logout">
      <WithTooltip text="Logout" enabled={!!collapsed}>
        <button type="button" className="admin-nav-item" aria-label="Logout" onClick={event => onSidebarLogoutClick(event.currentTarget)}>
          <LogOut /><span className="sidebar-label">Logout</span>
        </button>
      </WithTooltip>
    </div>
  </>
}

export function AdminShell({ children, name, date, branding, grants }: {
  children: ReactNode; name: string; date: string; branding: WorkspaceBranding; grants?: StaffPermission[]
}) {
  const stored = useSyncExternalStore(subscribe, readPreference, expandedDefault)
  const [override, setOverride] = useState<boolean>()
  const collapsed = override ?? stored
  const tablet = useTabletLayout()
  const [drawer, setDrawer] = useState(false)
  const drawerTrigger = useRef<HTMLButtonElement>(null)
  const avatar = useRef<HTMLButtonElement>(null)
  const logoutFocus = useRef<HTMLElement>(null)
  const navigationGuard = useRef<((href: string) => boolean) | null>(null)
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false)
  const names = name.trim().split(/\s+/)
  const initials = [names[0], names.length > 1 ? names.at(-1) : undefined].map(part => part ? Array.from(part)[0] : '').join('').toLocaleUpperCase()
  const pathname = usePathname()
  const page = pathname.split('/')[2]
  const title = pathname === '/admin' ? `Hi, ${names[0]}` :
    Object.hasOwn(adminTitles, page) ? adminTitles[page] : 'Administration'
  const query = useSearchParams().toString()
  const accountHref = query ? '/admin/account?' + query : '/admin/account'

  function toggle() {
    const next = !collapsed
    try {
      localStorage.setItem(preference, String(next))
      setOverride(undefined)
      window.dispatchEvent(new Event(preference))
    } catch { setOverride(next) }
  }

  function openLogout(trigger: HTMLElement | null) {
    logoutFocus.current = trigger
    setLogoutDialogOpen(true)
  }

  function handleMenuCloseFocus(event: Event) {
    if (logoutFocus.current) event.preventDefault()
  }

  function restoreLogoutFocus() {
    const trigger = logoutFocus.current
    logoutFocus.current = null
    const target = trigger?.getClientRects().length ? trigger : avatar.current
    target?.focus()
  }

  return <AdminNavigationGuard value={navigationGuard}><Tooltip.Provider delayDuration={250}>
    {grants && <StaffUpdates />}
    <div className="admin-shell" data-collapsed={collapsed}>
      <a className="admin-skip" href="#admin-main">Skip to content</a>
      <aside className="admin-sidebar">
        <Sidebar
          collapsed={collapsed || tablet}
          tablet={tablet}
          toggle={toggle}
          branding={branding}
          grants={grants}
          onSidebarLogoutClick={openLogout}
        />
      </aside>
      <div className="admin-workspace">
        <header className="admin-header">
          <div className="admin-header-title">
            <Dialog.Root open={drawer} onOpenChange={setDrawer}>
              <Dialog.Trigger ref={drawerTrigger} className="admin-icon-button admin-mobile-toggle" aria-label="Open navigation"><Menu size={22} /></Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className="admin-drawer-overlay" />
                <Dialog.Content className="admin-sidebar admin-drawer" aria-describedby={undefined} onCloseAutoFocus={handleMenuCloseFocus}>
                  <Dialog.Title className="sr-only">{grants ? 'Staff navigation' : 'Administrator navigation'}</Dialog.Title>
                  <Sidebar
                    mobile
                    close={() => setDrawer(false)}
                    branding={branding}
                    grants={grants}
                    onSidebarLogoutClick={() => { openLogout(drawerTrigger.current); setDrawer(false) }}
                  />
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
            <div><h1 id="admin-page-title">{title}</h1><p><time>{date}</time></p></div>
          </div>
          <div className="admin-header-controls">
            <AdminNotifications access={grants ? grants.filter(grant => grant === 'reservations.view' || grant === 'payments.view').join(' ') : 'administrator'} />
            <DropdownMenu.Root>
              <DropdownMenu.Trigger ref={avatar} className="admin-avatar" aria-label="Account menu">{initials}</DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content className="admin-floating admin-account-menu" sideOffset={12} align="end" onCloseAutoFocus={handleMenuCloseFocus}>
                  <DropdownMenu.Label className="admin-account-identity">
                    <span className="admin-avatar" aria-hidden="true">{initials}</span><span><strong>{name}</strong><small>{grants ? 'Staff' : 'Administrator'}</small></span>
                  </DropdownMenu.Label>
                  {!grants && <DropdownMenu.Item asChild><Link href={accountHref} onNavigate={event => {
                    if (navigationGuard.current?.(accountHref)) event.preventDefault()
                  }}><Settings size={17} />Account Settings<ChevronRight size={15} className="admin-account-chevron" /></Link></DropdownMenu.Item>}
                  <DropdownMenu.Item onSelect={() => openLogout(avatar.current)}><LogOut size={17} />Logout</DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </header>
        <main id="admin-main" className="admin-main">{children}</main>
      </div>
    </div>
    <LogoutConfirmation
      open={logoutDialogOpen}
      onOpenChange={setLogoutDialogOpen}
      action={grants ? logoutStaff : logoutAdministrator}
      restoreFocus={restoreLogoutFocus}
    />
  </Tooltip.Provider></AdminNavigationGuard>
}
