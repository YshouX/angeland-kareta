import { publicFacilityFixtures as prototypeFacilities } from '../tests/fixtures/public-facilities'
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { hydrateRoot } from 'react-dom/client'
import AuthPage from '@/components/auth/auth-page'
import LandingPage from '@/components/public/landing-page'
import { defaultSlides } from '@/lib/website-content'

beforeEach(() => {
  window.matchMedia = vi.fn().mockImplementation(query => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  localStorage.clear(); sessionStorage.clear()
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals() })

describe('migrated authentication pages', () => {
  it('validates the shared sign-in form, remembers email, and links to Customer registration', async () => {
    vi.useFakeTimers()
    render(<AuthPage mode="signin" />)
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }))
    expect(screen.getByText('Enter your email address.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Email Address'), { target: { value: 'guest@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'resort123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect((screen.getByLabelText('Password') as HTMLInputElement).type).toBe('text')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Remember me' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }))
    expect(localStorage.getItem('reserba-remembered-email')).toBe('guest@example.com')
    expect(screen.getByRole('link', { name: 'Sign up' }).getAttribute('href')).toBe('/sign-up')
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeTruthy()
    await act(async () => { vi.advanceTimersByTime(6000) })
    expect(screen.getByRole('button', { name: /Show slide 2/ }).getAttribute('aria-current')).toBe('true')
  })
  it('keeps Customer registration separate and links back to shared sign-in', () => {
    render(<AuthPage mode="signup" facilityId="amihan" />)
    expect(screen.getByRole('heading', { name: 'Create a Customer Account' })).toBeTruthy()
    expect(screen.queryByText('CUSTOMER REGISTRATION')).toBeNull()
    expect(screen.getByText('Sign up to request a reservation and manage your bookings.')).toBeTruthy()
    const google = screen.getByRole('button', { name: 'Sign up with Google' })
    const createAccount = screen.getByRole('button', { name: 'Create account' })
    expect(screen.getByLabelText(/First name/).compareDocumentPosition(createAccount) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(createAccount.compareDocumentPosition(google) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText('or')).toBeTruthy()
    expect(google.compareDocumentPosition(screen.getByRole('link', { name: 'Sign in' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByLabelText(/First name/)).toBeTruthy()
    expect(screen.getByLabelText(/Middle name/)).toBeTruthy()
    expect(screen.getByLabelText(/Last name/)).toBeTruthy()
    expect(screen.getByLabelText(/Suffix/)).toBeTruthy()
    expect(screen.getByLabelText(/Contact number/)).toBeTruthy()
    expect(screen.getByLabelText(/Date of birth/)).toBeTruthy()
    expect(screen.getByLabelText(/City or municipality/)).toBeTruthy()
    expect(screen.getByLabelText(/Confirm password/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('/sign-in?facility=amihan')
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByText('Enter your first name.')).toBeTruthy()
    expect(screen.getByText('Enter your contact number.')).toBeTruthy()
    expect(screen.getByText('Enter your date of birth.')).toBeTruthy()
  })
  it('shows verified email only after a successful handler and resets when the address changes', async () => {
    const verify = vi.fn().mockResolvedValue(true)
    render(<AuthPage mode="signup" onVerifyEmail={verify} />)
    fireEvent.change(screen.getByLabelText(/Email address/), { target: { value: 'maya@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }))
    expect(await screen.findByLabelText('Email verified')).toBeTruthy()
    expect(verify).toHaveBeenCalledWith('maya@example.com')
    fireEvent.change(screen.getByLabelText(/Email address/), { target: { value: 'other@example.com' } })
    expect(screen.getByRole('button', { name: 'Verify' })).toBeTruthy()
    expect(screen.queryByLabelText('Email verified')).toBeNull()
  })
  it('does not claim verification or Google registration without backend handlers', async () => {
    render(<AuthPage mode="signup" />)
    fireEvent.change(screen.getByLabelText(/Email address/), { target: { value: 'maya@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }))
    expect(screen.getByText('Email verification is not connected yet.')).toBeTruthy()
    expect(screen.queryByLabelText('Email verified')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Sign up with Google' }))
    expect(screen.getByText('Google account creation is not connected yet.')).toBeTruthy()
  })
  it('starts Google sign-up without validating the email registration form', async () => {
    const googleRegistration = vi.fn().mockResolvedValue(undefined)
    render(<AuthPage mode="signup" onGoogleRegistration={googleRegistration} />)
    fireEvent.click(screen.getByRole('button', { name: 'Sign up with Google' }))
    expect(googleRegistration).toHaveBeenCalledOnce()
    expect(screen.queryByText('Enter your first name.')).toBeNull()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign up with Google' }).hasAttribute('disabled')).toBe(false))
  })
  it('prefills Google names and requests the remaining profile information', async () => {
    const register = vi.fn().mockResolvedValue(null)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json([{ id: '1', label: 'Doña Remedios Trinidad, Bulacan' }])))
    render(<AuthPage mode="signup" customer={{
      profileEmail: 'guest@example.test', profileNames: { firstName: 'Maya', lastName: 'Santos' },
      register,
    }} />)
    expect((screen.getByLabelText(/First name/) as HTMLInputElement).value).toBe('Maya')
    expect((screen.getByLabelText(/Last name/) as HTMLInputElement).value).toBe('Santos')
    expect(screen.queryByLabelText(/Confirm password|Middle name|Suffix/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Verify' })).toBeNull()
    fireEvent.change(screen.getByLabelText(/Contact number/), { target: { value: '09123456789' } })
    fireEvent.change(screen.getByLabelText(/Date of birth/), { target: { value: '2000-01-01' } })
    const location = screen.getByRole('combobox', { name: 'City or municipality' })
    fireEvent.change(location, { target: { value: 'Dona Rem' } })
    fireEvent.click(await screen.findByRole('option', { name: 'Doña Remedios Trinidad, Bulacan' }))
    fireEvent.click(screen.getByRole('button', { name: 'Complete profile' }))
    await waitFor(() => expect(register).toHaveBeenCalledWith(expect.objectContaining({
      firstName: 'Maya', lastName: 'Santos', contactNumber: '09123456789', dateOfBirth: '2000-01-01', originLocation: '1',
    })))
  })
  it('disables slideshow autoplay for reduced motion', async () => {
    window.matchMedia = vi.fn().mockImplementation(query => ({ matches: query.includes('prefers-reduced-motion'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    vi.useFakeTimers()
    render(<AuthPage mode="signin" />)
    await act(async () => { vi.advanceTimersByTime(12000) })
    expect(screen.getByRole('button', { name: /Show slide 1/ }).getAttribute('aria-current')).toBe('true')
  })
  it.each(['signin', 'signup'] as const)('visibly advances and loops the %s slideshow', async mode => {
    vi.useFakeTimers()
    render(<AuthPage mode={mode} slides={['agos', 'balete', 'siklab'].map((area, index) => ({
      ...defaultSlides[index], url: `/assets/resort-maps/pook-${area}.png`,
    }))} />)
    const activeImage = () => document.querySelector('[data-active="true"] img')?.getAttribute('src')
    expect(activeImage()).toContain('pook-agos.png')
    await act(async () => { vi.advanceTimersByTime(6000) })
    expect(screen.getByRole('button', { name: /Show slide 2/ }).getAttribute('aria-current')).toBe('true')
    expect(activeImage()).toContain('pook-balete.png')
    await act(async () => { vi.advanceTimersByTime(6000) })
    expect(activeImage()).toContain('pook-siklab.png')
    await act(async () => { vi.advanceTimersByTime(6000) })
    expect(screen.getByRole('button', { name: /Show slide 1/ }).getAttribute('aria-current')).toBe('true')
    expect(activeImage()).toContain('pook-agos.png')
    fireEvent.click(screen.getByRole('button', { name: /Show slide 3/ }))
    expect(screen.getByRole('button', { name: /Show slide 3/ }).getAttribute('aria-current')).toBe('true')
  })
})

describe('migrated public page', () => {
  it.each([
    ['Rooms & Huts', 'Amihan Teepee Room', '4–6 Pax', 'Day Tour', '₱2,500', 'Overnight', '₱3,500', 'Room inclusions'],
    ['Day Tour Cottages', 'Small Umbrella Cottage', '2–6 Pax', 'Day Tour', '₱350', '', '', 'Cottage inclusions'],
    ['Camping', 'Teepee Tent', '2–3 Pax', 'Tent rental', '₱600 per tent', '', '', 'Tent inclusions'],
    ['Pavilions & Events', 'Pavilions 1 & 2', '30–50 Pax per pavilion', 'Pavilion rental', '₱2,500 per pavilion', '', '', 'Pavilion inclusions'],
  ] as const)('shows %s details with the correct rate units', async (category, name, capacity, firstLabel, firstPrice, secondLabel, secondPrice, inclusionsHeading) => {
    const user = userEvent.setup()
    render(<LandingPage facilities={prototypeFacilities} />)
    await user.click(screen.getByRole('tab', { name: category }))
    const panel = screen.getByRole('tabpanel', { name: category })
    const card = within(panel).getByRole('heading', { name }).closest('article') as HTMLElement
    await user.click(within(card).getByRole('button', { name: /View Details/ }))
    const dialog = screen.getByRole('dialog')
    const header = dialog.querySelector('[data-slot="facility-dialog-header"]') as HTMLElement
    const scroll = dialog.querySelector('[data-slot="facility-dialog-scroll"]') as HTMLElement
    const footer = dialog.querySelector('[data-slot="facility-dialog-footer"]') as HTMLElement
    expect(within(header).getByRole('heading', { name })).toBeTruthy()
    expect(header.textContent).toContain(capacity)
    expect(scroll.textContent).toContain(firstLabel)
    expect(scroll.textContent).toContain(firstPrice)
    if (secondLabel) { expect(scroll.textContent).toContain(secondLabel); expect(scroll.textContent).toContain(secondPrice) }
    expect(scroll.textContent).not.toContain('Overnight / Rental')
    expect(within(scroll).getByText('Entrance fees and other charges are separate.')).toBeTruthy()
    expect(within(scroll).getByText('Rates are subject to change without prior notice.')).toBeTruthy()
    expect(within(scroll).getByRole('heading', { name: inclusionsHeading })).toBeTruthy()
    expect(within(header).getByRole('button', { name: 'Close facility details' })).toBeTruthy()
    expect(within(footer).getByRole('link', { name: /Book this facility/ })).toBeTruthy()
    expect(header.compareDocumentPosition(scroll) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(scroll.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
  it('groups Amihan inclusions and restores focus after Escape', async () => {
    const user = userEvent.setup()
    render(<LandingPage facilities={prototypeFacilities} />)
    const trigger = within(screen.getByRole('tabpanel', { name: 'Rooms & Huts' })).getAllByRole('button', { name: /View Details/ })[0]
    await user.click(trigger)
    const dialog = screen.getByRole('dialog')
    const scroll = dialog.querySelector('[data-slot="facility-dialog-scroll"]') as HTMLElement
    expect(within(scroll).getByText('Resort grounds')).toBeTruthy()
    const room = within(scroll).getByRole('heading', { name: 'Room inclusions' }).parentElement as HTMLElement
    const access = within(scroll).getByRole('heading', { name: 'Resort access' }).parentElement as HTMLElement
    expect(room.textContent).toContain('Air-conditioned room')
    expect(room.textContent).toContain('3 comfortable mattresses')
    expect(room.textContent).toContain('First aid kit')
    expect(access.textContent).toContain('Full access to resort facilities')
    expect(access.textContent).toContain('Free use of the grill, kitchen, and utensil set')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })
  it('shows comparable day tour cottages from facility data', async () => {
    render(<LandingPage facilities={prototypeFacilities} />)
    await userEvent.click(screen.getByRole('tab', { name: 'Day Tour Cottages' }))
    const panel = screen.getByRole('tabpanel', { name: 'Day Tour Cottages' })
    const cards = [...panel.querySelectorAll('[data-facility-id]')]
    expect(cards).toHaveLength(4)
    for (const [card, name, capacity, rate] of [
      ['umbrella-small', 'Small Umbrella Cottage', '2–6 Pax', '₱350'],
      ['umbrella-big', 'Big Umbrella Cottage', '7–12 Pax', '₱600'],
      ['liwanag', 'Liwanag Cottage', '12–15 Pax', '₱1,400'],
      ['sulyap', 'Sulyap Cottage', '8–10 Pax', '₱800'],
    ] as const) {
      const article = panel.querySelector(`[data-facility-id="${card}"]`) as HTMLElement
      expect(article).toBeTruthy()
      expect(within(article).getByRole('heading', { name })).toBeTruthy()
      expect(article.textContent).toContain(capacity)
      expect(article.textContent).toContain(rate)
      expect(within(article).getByRole('button', { name: /View Details/ })).toBeTruthy()
    }
    await userEvent.click(within(cards[2] as HTMLElement).getByRole('button', { name: /View Details/ }))
    expect(within(screen.getByRole('dialog')).getByRole('heading', { name: 'Liwanag Cottage' })).toBeTruthy()
  })
  it('links visit costs directly to the full rate headings', () => {
    render(<LandingPage facilities={prototypeFacilities} />)
    const nav = screen.getByRole('navigation', { name: 'Full visit cost tables' })
    for (const [label, id] of [['Entrance Fees', 'entrance-fees'], ['Parking Rates', 'parking-rates'], ['Tour Guide Rates', 'tour-guide-rates']] as const) {
      expect(within(nav).getByRole('link', { name: label }).getAttribute('href')).toBe(`#${id}`)
      const heading = document.getElementById(id)
      expect(heading?.tagName).toMatch(/^H[23]$/)
    }
    expect(screen.getByText('A tour guide is required for every visit to the falls.')).toBeTruthy()
    expect(screen.getByRole('row', { name: /Adults.*ages 16/ }).textContent).toContain('₱100 / person')
    expect(screen.getByRole('row', { name: /Adults.*ages 16/ }).textContent).toContain('₱200 / person')
  })
  it('keeps the hero booking and facilities actions without a decorative slide count', () => {
    render(<LandingPage facilities={prototypeFacilities} />)
    expect(screen.getByRole('heading', { name: 'Spend a day by Kareta Falls.' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Browse Facilities & Rates/ }).getAttribute('href')).toBe('#facilities')
    expect(screen.queryByText('01 / 03')).toBeNull()
  })
  it('hydrates server markup before facility controls are used', async () => {
    const container = document.createElement('div')
    container.innerHTML = renderToString(<LandingPage facilities={prototypeFacilities} />)
    document.body.append(container)
    const recoverable = vi.fn()
    const root = hydrateRoot(container, <LandingPage facilities={prototypeFacilities} />, { onRecoverableError: recoverable })
    await act(async () => {})
    const cottages = within(container).getByRole('tab', { name: 'Day Tour Cottages' })
    await userEvent.click(cottages)
    expect(cottages.getAttribute('data-state')).toBe('active')
    expect(recoverable).not.toHaveBeenCalled()
    await act(async () => { root.unmount() })
    container.remove()
  })
  it('opens a facility dialog and carries the selection to sign-in', async () => {
    render(<LandingPage facilities={prototypeFacilities} />)
    await userEvent.click(screen.getByRole('tab', { name: 'Camping' }))
    const panel = screen.getByRole('tabpanel', { name: 'Camping' })
    fireEvent.click(within(panel).getAllByRole('button', { name: /View Details/ })[0])
    const bookingLink = within(screen.getByRole('dialog')).getByRole('link', { name: /Book this facility/ })
    expect(bookingLink.getAttribute('href')).toBe('/sign-in?facility=teepee-tent')
    fireEvent.click(bookingLink)
    expect(sessionStorage.getItem('reserba-selected-facility')).toBe('teepee-tent')
    expect(screen.queryByText('RESERVATION ENTRY · DEMO')).toBeNull()
  })
  it('switches resort maps and zooms the selected image', async () => {
    render(<LandingPage facilities={prototypeFacilities} />)
    await userEvent.click(screen.getByRole('tab', { name: 'Pook Siklab' }))
    expect(screen.getByRole('img', { name: /Aerial map of Pook Siklab/ }).getAttribute('src')).toContain('pook-siklab.png')
    fireEvent.click(screen.getByRole('button', { name: /View Full Map/ }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Zoom in' }))
    expect(within(screen.getByRole('dialog')).getByText('125%')).toBeTruthy()
  })
  it('switches all four facility tabs repeatedly with mouse, touch, and keyboard', async () => {
    const user = userEvent.setup()
    render(<LandingPage facilities={prototypeFacilities} />)
    for (const [label, card] of [['Rooms & Huts', 'Amihan Teepee Room'], ['Day Tour Cottages', 'Small Umbrella Cottage'], ['Camping', 'Teepee Tent'], ['Pavilions & Events', 'Pavilions 1 & 2'], ['Rooms & Huts', 'Amihan Teepee Room']] as const) {
      const tab = screen.getByRole('tab', { name: label })
      await user.click(tab)
      expect(tab.getAttribute('aria-selected')).toBe('true')
      expect(within(screen.getByRole('tabpanel', { name: label })).getByText(card)).toBeTruthy()
    }
    const camping = screen.getByRole('tab', { name: 'Camping' })
    await user.pointer([{ keys: '[TouchA>]', target: camping }, { keys: '[/TouchA]' }])
    expect(camping.getAttribute('aria-selected')).toBe('true')
    camping.focus()
    await user.keyboard('{ArrowRight}')
    const events = screen.getByRole('tab', { name: 'Pavilions & Events' })
    expect(events.getAttribute('data-state')).toBe('active')
    expect(within(screen.getByRole('tabpanel', { name: 'Pavilions & Events' })).getByText('Pavilions 1 & 2')).toBeTruthy()
  })
  it('opens two different facility details in succession without card photo buttons', async () => {
    const user = userEvent.setup()
    render(<LandingPage facilities={prototypeFacilities} />)
    const panel = screen.getByRole('tabpanel', { name: 'Rooms & Huts' })
    expect(within(panel).queryByRole('button', { name: /View Photos/ })).toBeNull()
    const details = within(panel).getAllByRole('button', { name: /View Details/ })
    await user.pointer([{ keys: '[TouchA>]', target: details[0] }, { keys: '[/TouchA]' }])
    expect(within(screen.getByRole('dialog')).getByRole('heading', { name: 'Amihan Teepee Room' })).toBeTruthy()
    await user.keyboard('{Escape}')
    details[1].focus()
    await user.keyboard('{Enter}')
    expect(within(screen.getByRole('dialog')).getByRole('heading', { name: 'Ginhawa Regular Rooms 1 & 2' })).toBeTruthy()
  })
  it('opens the park gallery and links booking directly to sign-in', async () => {
    const user = userEvent.setup()
    render(<LandingPage facilities={prototypeFacilities} />)
    await user.click(screen.getByRole('button', { name: 'View Photos' }))
    expect(within(screen.getByRole('dialog')).getByText('Swimming pool & falls')).toBeTruthy()
    await user.keyboard('{Escape}')
    const bookingLinks = screen.getAllByRole('link', { name: /Book a Visit/ })
    expect(bookingLinks.length).toBeGreaterThanOrEqual(2)
    expect(bookingLinks.every(link => link.getAttribute('href') === '/sign-in')).toBe(true)
    sessionStorage.setItem('reserba-selected-facility', 'amihan')
    fireEvent.click(bookingLinks[0])
    expect(sessionStorage.getItem('reserba-selected-facility')).toBeNull()
    expect(screen.queryByText('RESERVATION ENTRY · DEMO')).toBeNull()
  })
  it.each([
    ['Rooms & Huts', 'Amihan Teepee Room'],
    ['Day Tour Cottages', 'Small Umbrella Cottage'],
    ['Camping', 'Camping Tent'],
    ['Pavilions & Events', 'Pavilions 1 & 2'],
  ])('enlarges a photo from %s and returns to the same details', async (category, name) => {
    const user = userEvent.setup()
    render(<LandingPage facilities={prototypeFacilities} />)
    await user.click(screen.getByRole('tab', { name: category }))
    const card = within(screen.getByRole('tabpanel', { name: category })).getByText(name).closest('article')!
    await user.click(within(card).getByRole('button', { name: /View Details/ }))
    const details = screen.getByRole('dialog', { name })
    const scroll = details.querySelector('[data-slot="facility-dialog-scroll"]') as HTMLElement
    scroll.scrollTop = 80
    const opener = within(details).getAllByRole('button', { name: /Enlarge photo/ })[0]
    opener.focus()
    await user.keyboard('{Enter}')
    const viewer = screen.getByRole('dialog', { name: 'Full-size photo · ' + name })
    expect(within(viewer).getByRole('img', { name: 'Resort grounds' })).toBeTruthy()
    expect(within(viewer).getByRole('button', { name: 'Close enlarged photo' })).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('button', { name: 'Close enlarged photo' })).toBeNull()
    expect(screen.getByRole('dialog', { name })).toBeTruthy()
    expect(scroll.scrollTop).toBe(80)
    expect(document.activeElement).toBe(opener)
  })
  it('keeps camping capacity and rental terms without internal placeholders', async () => {
    const user = userEvent.setup()
    render(<LandingPage facilities={prototypeFacilities} />)
    await user.click(screen.getByRole('tab', { name: 'Camping' }))
    const buttons = within(screen.getByRole('tabpanel', { name: 'Camping' })).getAllByRole('button', { name: /View Details/ })
    await user.click(buttons[1])
    expect(within(screen.getByRole('dialog')).getByText(/Sleeping capacity: 2–3 Pax/)).toBeTruthy()
    expect(within(screen.getByRole('dialog')).getByText('₱300 per tent for 2 Pax')).toBeTruthy()
    expect(screen.queryByText(/Confirm pricing for a third Pax/)).toBeNull()
    await user.keyboard('{Escape}')
    await user.click(buttons[2])
    expect(within(screen.getByRole('dialog')).getByText('₱100 per tent')).toBeTruthy()
    expect(within(screen.getByRole('dialog')).getByText('Bring your own tent.')).toBeTruthy()
    expect(screen.queryByText(/Confirmed pitching rules/)).toBeNull()
  })
})
