import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { logoutAdministrator } from '@/app/admin/actions'
import { requireAdministrator, sessionCookie } from './auth'
import { loadDashboardReport } from './report'
import { defaultFilters, readReportParams } from './report-filters'

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  delete: vi.fn(),
  query: vi.fn(),
  redirect: vi.fn((path: string) => { throw new Error(path) }),
}))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: mocks.get, delete: mocks.delete }) }))
vi.mock('next/navigation', () => ({ redirect: mocks.redirect }))
vi.mock('./database', () => ({ adminDatabase: () => ({ query: mocks.query }) }))

const token = 'ab'.repeat(32)
const hash = 'reserba-admin:sha256:' + createHash('sha256').update(token).digest('hex')
const administrator = { id: '12', name: 'Test Administrator', email: 'admin@example.test' }

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('DATABASE_URL', 'postgresql://test.invalid')
})
afterEach(() => vi.unstubAllEnvs())

describe('Administrator boundary', () => {
  it('redirects anonymous reporting calls without querying the database', async () => {
    const { range } = readReportParams({}, '2026-11-20')
    await expect(loadDashboardReport(defaultFilters, range, '2026-11-20', [])).rejects.toThrow('/sign-in')
    expect(mocks.query).not.toHaveBeenCalled()
  })

  it('checks a server-side token and rejects a Staff identity', async () => {
    mocks.get.mockReturnValue({ value: token })
    mocks.query.mockResolvedValue({ rows: [] })
    await expect(requireAdministrator()).rejects.toThrow('/sign-in?adminAccess=denied')
    expect(mocks.query).toHaveBeenCalledWith(expect.stringContaining('s.expires_at > now()'), [hash])
    expect(mocks.query).toHaveBeenCalledWith(expect.stringContaining('public.tblstaff_roles'), [hash])
  })

  it('returns the Administrator identity resolved from the session', async () => {
    mocks.get.mockReturnValue({ value: token })
    mocks.query.mockResolvedValue({ rows: [administrator] })
    await expect(requireAdministrator()).resolves.toEqual(administrator)
  })

  it('deletes the server-side session before clearing its cookie on logout', async () => {
    mocks.get.mockReturnValue({ value: token })
    mocks.query.mockResolvedValue({ rowCount: 1 })
    await expect(logoutAdministrator()).rejects.toThrow('/sign-in')
    expect(mocks.query).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM public.tbluser_sessions'), [hash])
    expect(mocks.delete).toHaveBeenCalledWith(sessionCookie)
    expect(mocks.query.mock.invocationCallOrder[0]).toBeLessThan(mocks.delete.mock.invocationCallOrder[0])
  })
})
