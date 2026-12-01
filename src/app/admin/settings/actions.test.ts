import { beforeEach, expect, it, vi } from 'vitest'
import { normalizePublicAddress, publicSettingsDefaults, settingsSections } from '@/lib/admin/settings-fields'
import { updateSettings } from './actions'

const mocks = vi.hoisted(() => ({ admin: vi.fn(), save: vi.fn(), revalidate: vi.fn() }))
vi.mock('@/lib/admin/auth', () => ({ requireAdministrator: mocks.admin }))
vi.mock('@/lib/admin/settings', () => ({ saveSettings: mocks.save }))
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidate }))

function form(section = 'general') {
  const data = new FormData()
  Object.entries(publicSettingsDefaults).forEach(([key, value]) => data.set(key, value))
  data.set('section', section)
  data.set('revision', 'loaded revision')
  return data
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.admin.mockResolvedValue({ id: '42' })
})

it('requires administrator authorization before processing a write', async () => {
  mocks.admin.mockRejectedValueOnce(new Error('denied'))
  await expect(updateSettings({}, form())).rejects.toThrow('denied')
  expect(mocks.save).not.toHaveBeenCalled()
})

it('returns field errors without persisting invalid data', async () => {
  const data = form()
  data.set('publicName', '   ')
  data.set('contactPhone', 'invalid')
  data.set('contactEmail', 'invalid')
  const result = await updateSettings({}, data)
  expect(Object.keys(result.errors ?? {}).sort()).toEqual(['contactEmail', 'contactPhone', 'publicName'])
  const policy = form('reservations')
  policy.set('bookingPolicyText', 'a'.repeat(2001))
  await expect(updateSettings({}, policy)).resolves.toMatchObject({ errors: { bookingPolicyText: expect.any(String) } })
  expect(mocks.save).not.toHaveBeenCalled()
})

it('rejects stale revisions without refreshing public settings', async () => {
  mocks.save.mockResolvedValueOnce(null)
  await expect(updateSettings({}, form())).resolves.toMatchObject({ message: expect.stringContaining('another session') })
  expect(mocks.revalidate).not.toHaveBeenCalled()
})

it('publishes normalized values with the server-resolved actor and refreshes the routes', async () => {
  const data = form()
  data.set('contactPhone', '   ')
  data.set('publicAddress', '  Do\u00c3\u00b1a Remedios Trinidad\r\nBulacan  ')
  data.set('bookingPolicyText', 'Out-of-section edit')
  data.set('updatedBy', '999')
  const snapshot = { values: { ...publicSettingsDefaults, contactPhone: '', publicAddress: 'Doña Remedios Trinidad\nBulacan' }, revision: 'new revision' }
  mocks.save.mockResolvedValueOnce(snapshot)
  await expect(updateSettings({}, data)).resolves.toEqual({ saved: snapshot, message: 'Settings saved.' })
  const general = Object.fromEntries(settingsSections.general.map(key => [key, snapshot.values[key]]))
  expect(mocks.save).toHaveBeenCalledWith(BigInt(42), 'loaded revision', 'general', general)
  expect(mocks.revalidate).toHaveBeenCalledWith('/admin', 'layout')
  expect(mocks.revalidate).toHaveBeenCalledWith('/')
  expect(mocks.revalidate).toHaveBeenCalledWith('/customer/facilities/book')
})

it('validates the editable section and limits a Reservations write to the public policy', async () => {
  await expect(updateSettings({}, form('payments'))).resolves.toMatchObject({ message: expect.any(String) })
  expect(mocks.save).not.toHaveBeenCalled()
  const policy = form('reservations')
  policy.set('publicName', '')
  policy.set('bookingPolicyText', ' New public policy ')
  mocks.save.mockResolvedValueOnce({ values: publicSettingsDefaults, revision: 'new revision' })
  await updateSettings({}, policy)
  expect(mocks.save).toHaveBeenCalledWith(BigInt(42), 'loaded revision', 'reservations', { bookingPolicyText: 'New public policy' })
})

it('repairs only the known address spelling and preserves other Unicode text', () => {
  expect(normalizePublicAddress('Do\u00c3\u00b1a Remedios Trinidad, barangay Peñafrancia')).toBe('Doña Remedios Trinidad, barangay Peñafrancia')
  expect(normalizePublicAddress('Doña Remedios Trinidad, AÃ±o')).toBe('Doña Remedios Trinidad, AÃ±o')
})
