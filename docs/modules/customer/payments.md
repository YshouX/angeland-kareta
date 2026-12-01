# Payment balance, verification, and checkout

Use the [payments source map](../../ai/codebase-map.md#customer-portal) for
the Customer page, Admin review, proof uploads, and PayMongo webhook. Read
[the database guide](../../architecture/database.md) for base grants and
[reservations](reservations.md) when a change affects booking policy or locks.

## Balance and eligibility

- Compute totals using recorded facility rates, entrance and add-on snapshots
  where present, and approved extension charges. Preserve the existing
  calculation for legacy bookings without a snapshot. Show totals or balances
  as unavailable when price data, rate units, or currency make them ambiguous.
- Count verified payments. Pending, rejected, voided, and refunded
  transactions leave the balance intact. Count repeated verified PayMongo
  references once. Preserve the transaction type and status of recorded
  down payments.
- Base collection on recorded charges and a determinable balance. A payment
  already in progress must resolve before collection continues for that
  booking. Keep payment approval and reservation confirmation in their
  own workflows. New payment writers must take the same reservation lock
  before checking pending payments or applying a balance.

## Down payment

New facility bookings accept a custom down payment of ₱500 up to the
rental total, or full payment. If the total is ₱500 or less the customer
pays the rental total. The server stores the required minimum with the
booking and shows the estimated balance separately from the actual balance.

Cash stays pending until authorized staff record the amount received.
A rejected or cancelled booking voids its uncollected cash record. Manual
transfers stay pending until staff verify the proof. A payment decision
refreshes the owner's open Dashboard, My Reservations, and Payment History.
Confirmation remains a separate reservation decision.

In **Customer Payment History**, **View Details** opens a centered dialog
with the transaction amount and status, payment and reservation details,
and any applicable proof, reminder, or checkout action. The dialog scrolls
internally, keeps its close control visible, and returns focus to the payment
views with the active filters intact.

**Outstanding Balances** cards show the visit schedule, verified progress,
and remaining balance. They distinguish cash due at the resort from the full
amount outstanding. **View Payment Details** opens the pending transaction if
one exists, or filters Transactions to the selected reservation. Fully paid
reservations remain accessible in Transactions and Reservations. The cards and
dialog use the same verified-payment progress calculation.

## Manual proof review

Configure `PAYMENT_WALLET_METHOD` as `gcash` or `maya` and set
`PAYMENT_WALLET_NAME` and `PAYMENT_WALLET_ACCOUNT` privately. Customers
can upload JPG, PNG, or WebP proofs up to 4 MB. Sharp validates and re-encodes
them as private JPEGs. Keep the decoder installed and allow multipart
requests of at least 4 MB plus 32 KB at the deployment proxy.

Admins use **Payments → Transactions → Pending Review** to open the
verification queue. Transactions include direct and extension payments.
Search by payment reference, reservation reference, or Customer name.
Date filters use the recorded payment date, or the submission date when
no payment date exists, with inclusive Manila calendar dates.

Open a transaction to inspect its balances and enlarge its private
proof. Compare the transfer with the resort wallet before confirming
approval. A confirmed rejection requires a Customer-visible reason.
Proof access is scoped to the Customer's own reservation and authorized
reviewers.

The Payment Details dialog distinguishes a recorded amount from submitted
cash still due at the resort. Admin and Staff see the payment type, method,
references, dates, and recorder where available. The cash collection and
proof review controls follow the operator's assigned permissions.

## Outstanding balances and cash collection

**Payments → Outstanding Balances** lists reservations with a positive
balance in the payable states. It flags unavailable totals separately.
The Reservation Balance and Payment Details dialogs both show recorded
charges, verified payments, remaining balance, and the verified share of
charges paid. Pending, rejected, or uncollected payments do not advance
the indicator. Unknown totals show an unavailable indicator.
Collect cash through **Record Payment** or open the existing pending
payment to resolve it first. The server applies the same payment plan as
Customer checkout, including the remaining minimum before confirmation. A new facility
booking can accept a replacement transfer up to its outstanding rental cost. An in-progress payment blocks additional cash
collection until it is resolved.

Cash collection locks the reservation, verifies the collectible amount,
and records the actor and audit event within the payment transaction.
Retrying the same cash form returns its existing payment. Recording cash
or approving a proof updates payment history and leaves the separate
reservation confirmation workflow in place.

## PayMongo QR Ph

Set these variables for **Vercel Preview**. The checkout and webhook are
disabled unless Vercel identifies the deployment as Preview, the database
is Neon `angeland_demo`, and the selected booking is eligible.

| Variable | Preview value |
| --- | --- |
| `DATABASE_URL` | TLS connection to Neon `angeland_demo` |
| `AUTH_URL` | Stable HTTPS Preview origin |
| `PAYMONGO_ALLOW_TEST_PAYMENTS` | `true` |
| `PAYMONGO_DEMO_RESERVATION_REFERENCE` | Exact reference of one synthetic Customer-owned reservation |
| `PAYMONGO_SECRET_KEY` | PayMongo test secret key beginning with `sk_test_` |
| `PAYMONGO_WEBHOOK_SECRET` | Signing secret from the PayMongo test webhook |

Register `https://<stable-preview-host>/api/paymongo/webhook` in PayMongo
Test Mode and subscribe to `checkout_session.payment.paid`. Keep Preview
protection in place. If delivery is blocked, coordinate a restricted
automation bypass with the Vercel owner. Keep the bypass value private. See
[Vercel’s automation bypass documentation](https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/protection-bypass-automation).

In **Payment History → Remaining balances**, use **See payment options →
Test online payment** on the selected reservation. For the ₱500 test, use
a pending ₱2,000 booking with a recorded ₱500 deposit and no pending or
confirmed payments. The application calculates the amount and creates one
reusable PayMongo Hosted Checkout session for that attempt. Returning
from checkout leaves the payment pending. An authenticated provider lookup
must confirm the linked test session, PHP amount, and currency before the
reservation balance changes. A Customer can also check, resume, or cancel an
open checkout. On confirmation, the example balance becomes ₱1,500. See
[PayMongo Hosted Checkout](https://docs.paymongo.com/docs/payment-channels-hosted-checkout).

Use only PayMongo’s test simulator. PayMongo can generate a real QR Ph code
in test mode. Scanning it with a real bank or wallet app can move money.
If hosted simulation is unavailable, use PayMongo **Test Events** to verify
webhook delivery. A sample event for an unlinked session leaves the booking
unchanged. The separate GCash option depends on the test account’s enabled
methods. See [payment testing](https://docs.paymongo.com/docs/payment-acceptance-testing)
and [account capabilities](https://docs.paymongo.com/docs/account-settings-account-capabilities).

## Database access

The schema includes provider checkout and rejection fields, a private
one-to-one proof table, and indexes protecting new checkout and manual
transfer records while accommodating legacy references.

Grant the app role reads and inserts for the payment and proof fields,
usage of the payment identity sequence, and column-level payment updates
for `provider_checkout_id`, `payment_status`, `reference_number`,
`payment_date`, `verified_at`, `verified_by`, and `rejection_reason`.
Preserve the [reservation lock and audit grants](reservations.md#database-access).
The review action requires `EXECUTE` on `angeland_require_admin`. Keep those
privileges on the server.
