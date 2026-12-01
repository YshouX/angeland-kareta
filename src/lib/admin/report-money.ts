const group = new Intl.NumberFormat('en-PH')

// pg supplies numeric sums as decimal strings. Group the integer portion with BigInt
// so even aggregated amounts beyond Number.MAX_SAFE_INTEGER retain their cents.
export function reportMoney(currency: string, amount: string) {
  const [whole, cents] = amount.split('.')
  return (currency === 'PHP' ? '₱' : currency) + '\u202f' + group.format(BigInt(whole)) + (cents && cents !== '00' ? '.' + cents : '')
}
