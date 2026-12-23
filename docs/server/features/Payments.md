# Payments (server)

> Settle-up records. A payment is an `expenses` row with `is_payment = true`, `split_type = 'payment'`. Last verified against code: 2026-12-23.

## Files
| Path | Role |
|---|---|
| `apps/web/src/server/features/Payments/handlers.ts` | `create` → 201 |
| `.../paymentsService.ts` | `createPayment(db, me, PaymentInput)` |
| `apps/web/src/app/api/payments/route.ts` | `POST` with `PaymentInput` body |
| `packages/core/src/splits.ts` | `paymentShares(from, to, amount)` |

## How it works
1. `createOnce(db, "expenses", p.id, me, …)`: an existing row with that id and the same fields is returned (retry-safe, offline queue; two concurrent sends with one id give one payment). An id already used by a non-payment → 409 `ID_TAKEN`. A repeat never adds a second copy, deleted or not, so group and friend detail list my newest 20 payment ids (`recordedPaymentIds`, read before the balances): Settle up can tell a payment whose reply was lost from one still on its way (B-116).
2. In `withTx`: a per-pair advisory lock (two payments can't both pay off one debt), then `lockEligible(c, me, groupId, [from, to])` = eligibility, then `lockUsers` (shared), then eligibility again, so a payment can't slip past a concurrent remove-friend / delete-group / delete-account balance check:
   - group: I'm a member (404) and both parties are members (422), memberships locked FOR SHARE.
   - no group: I must be `from` or `to` (422), and the other must be my friend (422).
3. `requireOwed`: the amount must not exceed what `from` owes `to` now in that group (or outside groups) and currency, using the group's settleable debts (`shared/ledger.ts` `groupDebts` → core `settleableDebts`, the same list the group and friend pages show) or pairwise outside groups; else 422 `OVERPAYMENT`. One advisory lock per group (per pair outside groups). Restoring a deleted payment takes the same lock and re-runs `requireOwed`.
4. `writeExpense` with description `"Payment"`, category `general`, `splitType: "payment"`, shares from `paymentShares` (from: paid = amount; to: owed = amount), and a stored `splitInput` (exact split) that `loadExpenses` hides (`splitInput: null` for payments).
5. `logExpenseActivity(..., "payment_created")` and return the `Expense`.

Edits: `PATCH /api/expenses/:id` refuses payments with 400 ("delete and re-record"). Delete/restore use the normal expense endpoints.

## API / interface
| Method | Path | Auth | Input → Output | Errors |
|---|---|---|---|---|
| POST | `/api/payments` | yes | `PaymentInput {id?, groupId|null, fromUserId, toUserId, amountMinor, currencyCode, date, details?}` → 201 `Expense` | 400 (self-payment, validation), 404 not a member, 409 `ID_TAKEN`, 422 `NOT_PARTICIPANT_ELIGIBLE` / `OVERPAYMENT` |

## Rules and invariants
- `fromUserId ≠ toUserId` (zod refine + `paymentShares` throws `DUPLICATE_USER`).
- A payment moves the payer's net up and the receiver's down by the amount; balances settle through the same ledger as expenses.
- Any group member can record a payment between two other members.

## Tests
`Payments/paymentsService.test.ts`: group payment settles to zero, payment-shaped expense, group and non-group eligibility, route 201 and self-payment 400. Idempotency in `shared/sync.test.ts`; the overpay cap in `Payments/overpay.test.ts`; `recordedPaymentIds` (mine only, deleted too, newest first, read before the balances) in `Payments/recorded.test.ts`.

## Gotchas
- The `groupId` the client sends decides which ledger is settled. Paying a group debt with `groupId: null` would leave the group balance and create an opposite non-group one, so both apps settle a friend per group (`friendSettleDebts` in `@repo/core`, from `FriendDetail.groups`).
- No advance payments and no from/to choice (U-03); the server rejects more than is owed (CSV import is not capped).

## Known issues
U-03, F-04, F-10.
