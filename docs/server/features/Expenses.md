# Expenses (server)

> Create, read, list, edit, soft-delete and restore expenses (payments are expenses too; see Payments.md). Last verified against code: 2026-12-23.

## Files
| Path | Role |
|---|---|
| `apps/web/src/server/features/Expenses/handlers.ts` | thin handlers: list, create (201), get, update, remove, restore |
| `.../expensesService.ts` | `getExpense`, `createExpense`, `updateExpense` (+ system comments), `listExpenses` (keyset) |
| `.../expenseWrite.ts` | `requireVisible`, `requireWritable`, `checkEligibility`, `writeExpense`, `logExpenseActivity`, `ExpenseData` |
| `.../expenseView.ts` | `loadExpenses(db, ids, me)` → `Expense[]`; `iso(col)` |
| `.../lifecycle.ts` | `deleteExpense`, `restoreExpense` |
| `apps/web/src/app/api/expenses/route.ts`, `[id]/route.ts`, `[id]/restore/route.ts` | route wiring |

## How it works
### Create (`createExpense`, `expensesService.ts`)
1. `alreadyCreated(db, "expenses", i.id, me)`: same client id by me → return the existing expense; by someone else → 409 `ID_TAKEN`.
2. `withTx`: `prepare()` → non-group with fewer than 2 people → 422; `checkEligibility` (locks membership rows); `computeShares` (SplitError → 422 `SPLIT_INVALID`); `splitInput = {payers, split}` stored raw.
3. `writeExpense` inserts expense + shares (`unnest` arrays); for non-group expenses it befriends every pair of participants (on an edit, only pairs with someone new to the expense, so a typo fix can't re-create a friendship two people removed). Responses carry an optional `author` (the creator, even when not in the split).
4. `logExpenseActivity(..., "expense_created")`: payload `{description, amountMinor, currencyCode, netByUser}`, visible to share holders ∪ current group members.
5. Return `getExpense` (full `Expense`, money as strings).

### Update (`updateExpense`)
Full replace. `requireWritable` first; payments → 400. In the tx: `prepare` again (new group/participants re-checked), compute change notes (amount, description, date, "Paid by changed", "Shares changed"), `writeExpense(..., id)` (UPDATE + delete/reinsert shares), insert each note as a `system` comment, log `expense_updated` visible to old and new share holders, with `prevNetByUser` when the currency didn't change.

### Delete / restore (`lifecycle.ts`)
- Delete: `requireWritable`, then under the shared user locks `requireSettleable` (`settleable.ts`); set `deleted_at/by` and log `expense_deleted`. Deleting an already deleted expense is a no-op (offline replay).
- Restore: `requireWritable`, `lockEligible` on the stored share holders (checked again under the locks: someone who left or unfriended meanwhile → 422), clear `deleted_at`, log `expense_restored`.

### List (`listExpenses`)
- `groupId` → must be a member (deleted groups allowed); `friendId` → must be able to see them (`canSeeUser`: friends, a shared live group, or a shared live expense; else 404), expenses where both have a share; neither → `visibleTo(me)`. `q` (trimmed, ≤100, blank = none): `description ILIKE` or `details ILIKE`, with `%`/`_`/`\` escaped so they match literally (no index; F-05).
- Outside the group filter, expenses of soft-deleted groups are hidden. Deleted expenses are included (UI shows them struck through).
- Order `date DESC, created_at DESC, id DESC`; cursor = base64url(`date|id`); the boundary is the cursor's own date with the cursor row's `(created_at, id)`, so editing that row's date between pages can't skip rows. `limit` 1..50, default 20.

## API / interface
| Method | Path | Auth | Input → Output | Errors |
|---|---|---|---|---|
| GET | `/api/expenses` | yes | `ExpenseListQuery {limit, cursor?, groupId?, friendId?, q?}` → `Page<Expense>` | 400 bad cursor, 404 not member/not friend |
| POST | `/api/expenses` | yes | `ExpenseInput` → 201 `Expense` | 400, 404 not member, 409 `ID_TAKEN`, 422 `NOT_PARTICIPANT_ELIGIBLE` / `SPLIT_INVALID` |
| GET | `/api/expenses/:id` | yes | → `Expense` | 404 not visible |
| PATCH | `/api/expenses/:id` | yes | `ExpenseUpdate` → `Expense` | 400 payment, 404, 409 `STALE_EDIT`, 422 |
| DELETE | `/api/expenses/:id` | yes | → 204 | 404 |
| POST | `/api/expenses/:id/restore` | yes | → `Expense` | 404, 422 |

Comments and receipts on an expense: [Comments.md](Comments.md), [Receipts.md](Receipts.md).

## Rules and invariants
- Visibility: a share, or current membership of the group (`shared/access.ts` `visibleTo`). Write: visible and (group) member of a non-deleted group (`expenseWrite.ts:50`).
- Group expense: everyone involved must be a current member (`checkEligibility`, `expenseWrite.ts:62`). Non-group: I'm involved and everyone else is my friend.
- Shares always come from `computeShares`; the DB trigger re-checks sums at COMMIT.
- `splitInput` is returned as `null` for payments (`expenseView.ts`).
- `myNetMinor` = my paid − owed on that expense, "0" if I'm not on it.

## Tests
`settleable.test.ts` (unsettleable delete/edit, restore race), `concurrency.test.ts` (stale edit, multi-payer, replayed id), `expensesService.test.ts` (split types, eligibility, visibility, delete/restore), `handlers.test.ts` (HTTP status codes, money as strings), `updateList.test.ts` (edit notes, activity delta, list filters, pagination, same-day order). Authz matrix in `server/security/authz*.test.ts`, `audit/removedMember.test.ts`, `audit/eligibilityRace.test.ts`.

## Gotchas
- One payer per expense: creates require it (`ExpenseInput`). Imported multi-payer rows keep their payers through an edit only if amount, currency, payers and split are unchanged (`ExpenseUpdate`, `sameContent.ts`; otherwise `SPLIT_INVALID`).
- No unsettleable debt (`settleable.ts`): delete and edit are refused (422) when they would change the balance of someone who is no longer a member (group) or move a debt between two people who are no longer friends (no group).
- Stale edits: clients send `baseUpdatedAt` (the version the form opened on); if the row changed since → 409 `STALE_EDIT`, unless it already holds exactly what was sent (a re-sent edit). Old app versions omit it and are not checked.
- `updateExpense` reads the old row `FOR UPDATE` inside its tx, so history notes are right under concurrent edits.
- Edits, comments and receipts need a live expense (`requireWritable(..., {live: true})`); restore first.
- Writes take shared `lockUsers` on every participant (old and new) so balance checks wait for them.
- Same-id creates return the one expense (`createOnce`); a repeat with different fields is 409 `ID_TAKEN`, unless the expense was edited since.
- Rate limits (per user, per hour): create expense + payment share `money-write` (600), edit `expense-edit` (600). Offline queues wait out a 429.
- `?friendId=` uses `canSeeUser`.

## Known issues
None.
