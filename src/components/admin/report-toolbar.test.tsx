// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { ReportToolbar } from './report-toolbar'
import { defaultFilters, readReportParams, type ReportFacility } from '@/lib/admin/report-filters'

const push = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

beforeEach(() => {
  push.mockClear()
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const facilities: ReportFacility[] = [{ id: '14', name: 'Amihan Teepee Room', type: 'room', category: 'rooms' }]
const periodLabel = '14–20 Nov 2026'

it('discards a draft on close and applies one facility selection', () => {
  const { range } = readReportParams({ range: 'week' }, '2026-11-20')
  render(<ReportToolbar filters={defaultFilters} range={range} periodLabel={periodLabel} facilities={facilities} />)
  fireEvent.click(button(/^Filters$/))
  fireEvent.click(button('Booking Date'))
  expect(push).not.toHaveBeenCalled()
  fireEvent.click(button('Close filters'))
  fireEvent.click(button(/^Filters$/))
  expect(button('Visit Date').getAttribute('aria-pressed')).toBe('true')

  fireEvent.click(button('All Facilities'))
  fireEvent.click(button('Rooms & Huts'))
  const panel = within(screen.getByRole('dialog', { name: 'Filters' }))
  fireEvent.click(panel.getByRole('button', { name: /^Amihan Teepee Room/ }))
  expect(push).not.toHaveBeenCalled()
  fireEvent.click(button('Apply Filters'))
  expect(push).toHaveBeenCalledOnce()
  expect(push).toHaveBeenCalledWith('/admin?range=week&facility=facility%3A14', { scroll: false })
})

it('resets the draft and preserves the range when clearing a chip or all filters', () => {
  const { filters, range } = readReportParams({ range: 'week', basis: 'booking', status: 'pending' }, '2026-11-20')
  render(<ReportToolbar filters={filters} range={range} periodLabel={periodLabel} facilities={facilities} />)
  fireEvent.click(button(/Remove Status/))
  expect(push).toHaveBeenLastCalledWith('/admin?range=week&basis=booking', { scroll: false })
  fireEvent.click(button('Clear All'))
  expect(push).toHaveBeenLastCalledWith('/admin?range=week', { scroll: false })
  push.mockClear()

  fireEvent.click(button('Filters, 2 applied'))
  fireEvent.click(button('Reset'))
  expect(button('Visit Date').getAttribute('aria-pressed')).toBe('true')
  expect(button('All Statuses').getAttribute('aria-pressed')).toBe('true')
  expect(push).not.toHaveBeenCalled()
  fireEvent.click(button('Apply Filters'))
  expect(push).toHaveBeenCalledWith('/admin?range=week', { scroll: false })
})
