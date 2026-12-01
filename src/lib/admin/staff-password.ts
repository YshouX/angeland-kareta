export const staffPasswordMinLength = 14
export const staffPasswordMaxLength = 1024

export function validStaffPassword(value: unknown): value is string {
  return typeof value === 'string' && value.length >= staffPasswordMinLength && value.length <= staffPasswordMaxLength && !!value.trim()
}
