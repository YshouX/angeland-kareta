import { decodeJpegUpload } from '@/lib/image-upload'
import { proofByteLimit } from './payment-options'
export { boundedBody } from '@/lib/image-upload'

export function walletSettings() {
  const provider = process.env.PAYMENT_WALLET_METHOD?.trim().toLowerCase()
  const name = process.env.PAYMENT_WALLET_NAME?.trim()
  const account = process.env.PAYMENT_WALLET_ACCOUNT?.trim()
  if (!name || !account || (provider !== 'gcash' && provider !== 'maya')) return null
  return { provider, name, account, label: provider === 'gcash' ? 'GCash' : 'Maya' }
}

export function decodeProof(file: FormDataEntryValue | null) {
  return decodeJpegUpload(file, proofByteLimit)
}
