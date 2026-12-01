'use client'

import { useState, useRef, useSyncExternalStore, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CalendarDays, ChevronRight, House, LayoutDashboard, LogOut, Settings, UserRound, Wallet, X } from 'lucide-react'
import { Dialog, Popover, Tooltip } from 'radix-ui'
import { BrandLogo } from '@/components/shared/brand-logo'
import { useBrowserStorage } from '@/lib/use-browser-storage'
import { logoutCustomer } from '@/app/customer/actions'
import { LogoutConfirmation } from '@/components/shared/logout-confirmation'
import { ReservationNotifications } from './reservation-notifications'

export const customerLinks = [
  { path:'/customer', desktop:'Dashboard', mobile:'Home', Icon:LayoutDashboard },
  { path:'/customer/facilities', desktop:'Facilities', mobile:'Facilities', Icon:House },
  { path:'/customer/reservations', desktop:'Reservations', mobile:'Reservations', Icon:CalendarDays },
  { path:'/customer/payments', desktop:'Payment History', mobile:'Payments', Icon:Wallet },
  { path:'/customer/account', desktop:'Account', mobile:'Account', Icon:UserRound },
] as const

const desktopPreference = 'reserba-customer-sidebar-collapsed'
const laptopPreference = 'reserba-customer-laptop-sidebar-collapsed'
const compactSidebarQuery = '(64rem <= width < 80rem)'

function subscribeToSidebarLayout(listener: () => void) {
  const media = window.matchMedia(compactSidebarQuery)
  media.addEventListener('change', listener)
  return () => media.removeEventListener('change', listener)
}

function NavTooltip({ enabled, label, children }: { enabled: boolean; label: string; children: ReactNode }) {
  return <Tooltip.Root><Tooltip.Trigger asChild>{children}</Tooltip.Trigger>{enabled && <Tooltip.Portal>
    <Tooltip.Content className="customer-tooltip" side="right" sideOffset={10}>{label}</Tooltip.Content>
  </Tooltip.Portal>}</Tooltip.Root>
}

interface AccountContentsProps {
  name: string
  initials: string
  close?: () => void
  onLogoutClick: () => void
}

function AccountContents({ name, initials, close, onLogoutClick }: AccountContentsProps) {
  return <>
    <div className="customer-menu-name"><span className="customer-avatar" aria-hidden="true">{initials}</span><strong>{name}</strong></div>
    <Link href="/customer/account" onClick={close} className="customer-menu-link"><Settings size={17} />Account Settings<ChevronRight size={15} /></Link>
    <div className="customer-menu-logout">
      <button type="button" className="customer-menu-link" onClick={onLogoutClick}>
        <LogOut size={17} />Logout
      </button>
    </div>
  </>
}

export function CustomerShell({ firstName, name, children, logoSrc, websiteName }: {
  firstName: string; name: string; children: ReactNode; logoSrc?: string; websiteName: string
}) {
  const brand = <><BrandLogo src={logoSrc} /><span className="sidebar-label"><strong title={websiteName}>{websiteName}</strong><small>Kareta Falls Nature Park</small></span></>
  const pathname = usePathname()
  const details = pathname.startsWith('/customer/facilities/')
  const booking = pathname === '/customer/facilities/book'
  const isDashboard = pathname === '/customer'
  const isPayments = pathname === '/customer/payments'
  const isReservations = pathname === '/customer/reservations'
  const isReservationDetail = pathname.startsWith('/customer/reservations/')
  const current = (path: string) => pathname === path || (path !== '/customer' && pathname.startsWith(path + '/')) ? 'page' : undefined
  const heading = isDashboard ? `Hi, ${firstName}` : booking ? 'Book a Facility' : details ? 'Facility Details' : isReservationDetail ? 'Reservation Details' : isReservations ? 'Reservations' :
    customerLinks.find(link => link.path === pathname)?.desktop ?? 'Customer'
  const laptop = useSyncExternalStore(subscribeToSidebarLayout, () => window.matchMedia(compactSidebarQuery).matches, () => false)
  const savedDesktop = useBrowserStorage(desktopPreference)
  const savedLaptop = useBrowserStorage(laptopPreference)
  const preference = laptop ? laptopPreference : desktopPreference
  const [fallback, setFallback] = useState<Record<string, boolean>>({})
  const desktopCollapsed = fallback[desktopPreference] ?? savedDesktop === 'true'
  const laptopCollapsed = fallback[laptopPreference] ?? savedLaptop !== 'false'
  const collapsed = laptop ? laptopCollapsed : desktopCollapsed
  const [menu,setMenu] = useState(false)
  const [sheet,setSheet] = useState(false)
  const words = name.trim().split(/\s+/)
  const initials = [words[0],...(words.length > 1 ? [words.at(-1)!] : [])].map(word => Array.from(word)[0]).join('').toLocaleUpperCase()

  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false)
  const logoutFocus = useRef<HTMLElement>(null)
  const desktopAvatar = useRef<HTMLButtonElement>(null)
  const compactAvatar = useRef<HTMLButtonElement>(null)

  function toggle() {
    try {
      localStorage.setItem(preference,String(!collapsed))
      window.dispatchEvent(new StorageEvent('storage',{ key:preference }))
    } catch { setFallback(current => ({ ...current, [preference]: !collapsed })) }
  }

  function openLogout(trigger: HTMLElement | null) {
    logoutFocus.current = trigger
    setLogoutDialogOpen(true)
  }

  function handleAccountCloseFocus(event: Event) {
    if (logoutFocus.current) event.preventDefault()
  }

  function restoreLogoutFocus() {
    const trigger = logoutFocus.current
    logoutFocus.current = null
    if (trigger?.getClientRects().length) {
      trigger.focus()
      return
    }
    const avatar = compactAvatar.current?.getClientRects().length ? compactAvatar.current : desktopAvatar.current
    avatar?.focus()
  }

  return <Tooltip.Provider delayDuration={250}>
    <div className="customer-shell" data-desktop-collapsed={desktopCollapsed} data-laptop-collapsed={laptopCollapsed}>
      <a href="#customer-content" className="customer-skip">Skip to content</a>
      <aside className="customer-sidebar">
        <button type="button" className="customer-brand customer-sidebar-toggle" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed} aria-controls="customer-side-navigation" onClick={toggle}>{brand}</button>
        <nav aria-label="Customer navigation" id="customer-side-navigation">
          {customerLinks.map(({ path,desktop,Icon }) => <NavTooltip key={path} enabled={collapsed} label={desktop}>
            <Link href={path} aria-current={current(path)} aria-label={desktop} className="customer-nav-link"><Icon /><span className="sidebar-label">{desktop}</span></Link>
          </NavTooltip>)}
        </nav>
        <div className="customer-sidebar-logout">
          <NavTooltip enabled={collapsed} label="Logout">
            <button type="button" className="customer-nav-link" aria-label="Logout" onClick={event => openLogout(event.currentTarget)}>
              <LogOut /><span className="sidebar-label">Logout</span>
            </button>
          </NavTooltip>
        </div>
      </aside>
      <div className="customer-workspace">
        <header className="customer-header">
          <Link href="/customer" className="customer-brand customer-compact-brand" aria-label={`${websiteName} home`}>{brand}</Link>
          <div className="customer-desktop-greeting"><h1>{heading}</h1></div>
          <div className="customer-header-actions">
            <ReservationNotifications />
            <Popover.Root open={menu} onOpenChange={setMenu}>
              <Popover.Trigger ref={desktopAvatar} className="customer-avatar customer-desktop-avatar" aria-label="Account menu">{initials}</Popover.Trigger>
              <Popover.Portal>
                <Popover.Content align="end" sideOffset={12} className="customer-popover customer-account-popover" aria-label="Account menu" onCloseAutoFocus={handleAccountCloseFocus}>
                  <AccountContents
                    name={name}
                    initials={initials}
                    close={() => setMenu(false)}
                    onLogoutClick={() => { openLogout(desktopAvatar.current); setMenu(false) }}
                  />
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
            <Dialog.Root open={sheet} onOpenChange={setSheet}>
              <Dialog.Trigger ref={compactAvatar} className="customer-avatar customer-compact-avatar" aria-label="Account menu">{initials}</Dialog.Trigger>
              <Dialog.Portal><Dialog.Overlay className="customer-overlay" />
                <Dialog.Content className="customer-sheet" aria-describedby={undefined} onCloseAutoFocus={handleAccountCloseFocus}>
                  <Dialog.Title className="sr-only">Account menu</Dialog.Title>
                  <Dialog.Close className="customer-sheet-close" aria-label="Close account menu"><X size={20} /></Dialog.Close>
                  <AccountContents
                    name={name}
                    initials={initials}
                    close={() => setSheet(false)}
                    onLogoutClick={() => { openLogout(compactAvatar.current); setSheet(false) }}
                  />
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          </div>
        </header>
        <main id="customer-content" className="customer-main">
          <h1 className="customer-compact-greeting">{heading}</h1>
          {isPayments && <p className="customer-secondary customer-payment-subtitle"></p>}
          {children}
        </main>
      </div>
      <nav className="customer-bottom-nav" aria-label="Customer navigation">
        {customerLinks.map(({ path, mobile, Icon }) => (
          <Link key={path} href={path} aria-current={current(path)}
            className={path === '/customer/reservations' ? 'customer-bottom-spotlight' : undefined}>
            <span className="customer-bottom-icon" aria-hidden="true"><Icon /></span>
            <span className="customer-bottom-label">{mobile}</span>
          </Link>
        ))}
      </nav>
    </div>
    <LogoutConfirmation
      open={logoutDialogOpen}
      onOpenChange={setLogoutDialogOpen}
      action={logoutCustomer}
      restoreFocus={restoreLogoutFocus}
      clearBottomNavigation
    />
  </Tooltip.Provider>
}
