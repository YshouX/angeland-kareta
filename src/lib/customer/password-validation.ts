export const customerPasswordMinLength = 8
export const customerPasswordMaxLength = 1024

export const validPassword = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length >= customerPasswordMinLength &&
  value.length <= customerPasswordMaxLength &&
  !!value.trim()
