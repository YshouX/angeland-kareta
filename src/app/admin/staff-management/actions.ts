'use server'

import { revalidatePath } from 'next/cache'
import { requireAdministrator } from '@/lib/admin/auth'
import { changeStaff, createStaff, restoreStaffRole, saveStaffRole, StaffInputError } from '@/lib/admin/staff-accounts'
import { staffManagementPath } from '@/lib/admin/staff-filters'
import { facilityId } from '@/lib/customer/facility-options'

export type StaffActionState = { error: string; message: string; id?: string }

function staffWriteError(error: unknown) {
  if (error instanceof StaffInputError) return error.message
  console.error('Staff management write failed', error instanceof Error ? error.name : '')
  return 'The change could not be saved. Try again.'
}

async function handle(work: () => Promise<string | void>, message: string): Promise<StaffActionState> {
  try {
    const id = await work()
    revalidatePath(staffManagementPath)
    return { error: '', message, ...(id && { id }) }
  } catch (error) {
    return { error: staffWriteError(error), message: '' }
  }
}

export async function addStaffAccount(_previous: StaffActionState, form: FormData) {
  const { id } = await requireAdministrator()
  return handle(() => createStaff(BigInt(id), form), 'Staff account created.')
}

export async function updateStaffAccount(reference: string, _previous: StaffActionState, form: FormData) {
  const { id } = await requireAdministrator()
  const target = facilityId(reference)
  const command = form.get('command')
  if (!target || (command !== 'edit' && command !== 'role' && command !== 'disable' && command !== 'enable' && command !== 'reset')) {
    return { error: 'Select a valid staff account and action.', message: '' }
  }
  if (command !== 'edit' && form.get('confirmed') !== 'yes') return { error: 'Confirm the change first.', message: '' }
  const messages = { edit: 'Staff information saved.', role: 'Role changed.', disable: 'Account disabled.',
    enable: 'Account enabled.', reset: 'Temporary password saved. Existing sessions were revoked.' }
  return handle(() => changeStaff(BigInt(id), target, command, form), messages[command])
}

async function handleRole<T>(work: () => Promise<T>): Promise<{ error: string; result?: T }> {
  try {
    const result = await work()
    revalidatePath(staffManagementPath)
    return { error: '', result }
  } catch (error) {
    return { error: staffWriteError(error) }
  }
}

export async function updateStaffRole(reference: string | null, form: FormData) {
  const { id } = await requireAdministrator()
  const role = facilityId(reference)
  if ((reference && !role) || form.get('confirmed') !== 'yes') return { error: 'Confirm the role changes first.' }
  return handleRole(() => saveStaffRole(BigInt(id), role ?? null, form))
}

export async function undoStaffRole(reference: string, receipt: string) {
  const { id } = await requireAdministrator()
  const role = facilityId(reference)
  const auditId = facilityId(receipt)
  if (!role || !auditId) return { error: 'This role update is unavailable to undo.' }
  return handleRole(() => restoreStaffRole(BigInt(id), role, auditId))
}
