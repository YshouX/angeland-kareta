'use client'

import { useActionState, useState, type FormEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Dialog } from 'radix-ui'
import { ArrowLeft, ChevronRight, ExternalLink, FileImage, Wallet, X } from 'lucide-react'
import { Dialog as CenteredDialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { payWithPayMongo, checkPayMongoCheckout } from '@/app/customer/(portal)/payments/actions'
import { proofByteLimit } from '@/lib/customer/payment-options'

export function PaymentPanel({ title, back, children, centered = false }: {
  title: string; back: string; children: ReactNode; centered?: boolean
}) {
  const router = useRouter()
  const onOpenChange = (open: boolean) => { if (!open) router.replace(back, { scroll: false }) }
  const restoreFocus = (event: Event) => {
    event.preventDefault()
    document.getElementById('payment-list-start')?.focus({ preventScroll: centered })
  }

  if (centered) return <CenteredDialog open onOpenChange={onOpenChange}>
    <DialogContent showCloseButton={false} aria-describedby={undefined} onCloseAutoFocus={restoreFocus}
      className="payment-details-dialog flex flex-col gap-0 overflow-hidden border-line bg-ivory p-0 shadow-md">
      <div className="payment-panel-header">
        <span className="payment-details-icon"><Wallet size={20} aria-hidden="true" /></span>
        <DialogTitle className="min-w-0 wrap-anywhere text-forest">{title}</DialogTitle>
        <DialogClose className="payment-details-close grid size-11 shrink-0 place-items-center rounded-full text-forest hover:bg-sage"
          aria-label="Close payment details"><X size={20} aria-hidden="true" /></DialogClose>
      </div>
      <div className="payment-panel-content">{children}</div>
    </DialogContent>
  </CenteredDialog>

  return <Dialog.Root open onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className="customer-overlay" />
      <Dialog.Content className="customer-sheet payment-panel" aria-describedby={undefined}
        onCloseAutoFocus={restoreFocus}>
        <div className="payment-panel-header">
          <Dialog.Close className="payment-panel-back" aria-label="Back to Payment History"><ArrowLeft size={20} /></Dialog.Close>
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Close className="customer-sheet-close payment-panel-close" aria-label="Close payment details"><X size={20} /></Dialog.Close>
        </div>
        <div className="payment-panel-content">{children}</div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

const testPaymentNotice = 'Use the PayMongo test simulator. Do not scan the QR code with a real bank or e-wallet app.'

export function CheckoutActions({ id, linked }: { id: string; linked: boolean }) {
  const [message, action, pending] = useActionState(checkPayMongoCheckout.bind(null, id), '')
  return <form className="payment-actions-form" action={action}>
    <fieldset disabled={pending} className="payment-actions">
      {linked && <button type="submit" name="operation" value="refresh" className="customer-button customer-primary">
        {pending ? 'Checking…' : 'Check status'}
      </button>}
      <button type="submit" name="operation" value="resume" className="customer-button">Resume test checkout</button>
      {linked && <button type="submit" name="operation" value="close" className="customer-button">Cancel test checkout</button>}
    </fieldset>
    <p className="reservation-help">{testPaymentNotice}</p>
    {message && <p className="payment-notice" role="status">{message}</p>}
  </form>
}

export function HostedCheckoutForm({ reservation }: { reservation: string }) {
  const [error, action, pending] = useActionState(payWithPayMongo.bind(null, reservation), '')
  return <form className="payment-actions-form" action={action}>
    <p className="reservation-help">PayMongo QR Ph test mode. {testPaymentNotice}</p>
    <button className="customer-button customer-primary" type="submit" disabled={pending}>
      {pending ? 'Opening test checkout…' : 'Test online payment'}<ExternalLink size={15} aria-hidden="true" />
    </button>
    {error && <p className="payment-form-error" role="alert">{error}</p>}
  </form>
}

export function WalletPaymentForm({ reservation, amount, maximum, wallet, today, back }: {
  reservation: string; amount: string; maximum?: string; today: string; back: string
  wallet: { name: string; account: string; label: string }
}) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setError('')
    const data = new FormData(event.currentTarget)
    const file = data.get('proof')
    if (!(file instanceof File) || !file.size) { setError('Choose an image of your receipt or screenshot.'); return }
    setPending(true)
    try {
      const response = await fetch('/api/customer/payments/proof', { method: 'POST', body: data })
      const result = await response.json()
      if (!response.ok || typeof result.id !== 'string' || !/^\d+$/.test(result.id)) {
        setError(typeof result.error === 'string' ? result.error : 'We couldn’t upload your proof of payment. Try again.')
        return
      }
      router.replace(back + (back.includes('?') ? '&' : '?') + 'payment=' + result.id + '&submitted=1', { scroll: false })
      router.refresh()
    } catch {
      setError('We couldn’t upload your proof of payment. Check your connection and try again.')
    } finally {
      setPending(false)
    }
  }
  return <form className="payment-wallet-form" data-reservations-pause="true" onSubmit={submit}>
    <input type="hidden" name="reservation" value={reservation} />
    <div className="payment-method-instructions">
      <h3>Transfer with {wallet.label}</h3>
      <dl><div><dt>Account name</dt><dd>{wallet.name}</dd></div><div><dt>Account number</dt><dd>{wallet.account}</dd></div></dl>
      <p>After sending the money, upload a receipt or screenshot. Your balance will update once the resort confirms your payment.</p>
    </div>
    <fieldset className="payment-form-fields" disabled={pending}>
      <label>Transfer reference number<Input name="reference" maxLength={80} autoComplete="off" required /></label>
      <div className="reservation-form-fields">
        <label>Amount you sent (₱)<Input name="amount" type="number" inputMode="decimal" min={maximum === undefined ? '0.01' : amount} max={maximum ?? amount} step=".01" defaultValue={amount} required /></label>
        <label>Transfer date<Input name="paidOn" type="date" max={today} defaultValue={today} required /></label>
      </div>
      <label>Proof of payment<Input name="proof" type="file" accept="image/jpeg,image/png,image/webp" required aria-describedby="payment-upload-help"
        onChange={event => {
          const next = event.target.files?.[0]
          if (next && (next.size > proofByteLimit || !['image/jpeg', 'image/png', 'image/webp'].includes(next.type))) {
            event.target.value = ''
            setError('Choose a JPG, PNG, or WebP image up to 4 MB.')
          } else setError('')
        }} /></label>
      <p id="payment-upload-help" className="reservation-help"><FileImage size={15} aria-hidden="true" /> JPG, PNG, or WebP · up to 4 MB</p>
    </fieldset>
    {error && <p className="payment-form-error" role="alert">{error}</p>}
    <button className="customer-button customer-primary" disabled={pending} type="submit">
      {pending ? 'Sending proof…' : 'Send proof for review'}<ChevronRight size={16} aria-hidden="true" />
    </button>
  </form>
}
