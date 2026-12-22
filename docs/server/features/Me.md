# Me (server)

> The signed-in user's profile, spending rows, and account deletion. Last verified against code: 2026-12-23.

## Files
| Path | Role |
|---|---|
| `apps/web/src/server/features/Me/handlers.ts` | `get`, `update`, `remove`; `DELETE_LIMIT` 10/h/user |
| `.../meService.ts` | `getMe`, `updateMe` |
| `.../spending.ts` | `listSpending` |
| `.../deleteAccount.ts` | `deleteAccount` (anonymise) |
| `apps/web/src/app/api/me/route.ts` | GET, PATCH, DELETE |
| `apps/web/src/app/api/me/spending/route.ts` | GET (inline handler) |

## How it works
- **GET /me**: `User {id, email, name, status, defaultCurrency}`.
- **PATCH /me**: COALESCE update of `name`, `default_currency`. Logs no activity.
- **GET /me/spending**: my `owed_minor` for every non-deleted, non-payment expense where owed > 0, excluding deleted groups, oldest first. Paged on (date, id): `?limit` (default 500, max 1000) and `?cursor`; the client fetches every page and aggregates with core `summarizeSpending`.
- **DELETE /me** `{code}` (code obtained via `POST /auth/start` with my own email):
  1. `guardCode(user.email, () => checkCode(...))`: same daily wrong-guess cap as sign-in; wrong → 400 `INVALID_CODE`. The code is deleted atomically on use (single-use; a second request with it gets `INVALID_CODE`).
  2. `deleteAccount` in one tx: lock my user row; `myDebts` (settleable group debts involving me + non-group pairwise) not empty → 409 `BALANCES_NOT_SETTLED`.
  3. Leave every non-deleted group (`removeMemberIn`), delete friendships, sessions, my rate-limit keys (`code-fail:<email>`, `auth-code-email:<email>`) and email codes; rename `friend_added` payload names to "Deleted user"; set `name = 'Deleted user'`, `email = 'deleted+<id>@invalid'`, `status = 'deleted'`. Groups left with no members are soft-deleted. A deleted user can't be put on new expenses or payments (the eligibility query skips `status = 'deleted'`), even in a restored group.
  4. 204 with a clearing `Set-Cookie`.

## API / interface
| Method | Path | Auth | Input → Output | Errors |
|---|---|---|---|---|
| GET | `/api/me` | yes | → `User` | 401 |
| PATCH | `/api/me` | yes | `UpdateMe {name?, defaultCurrency?}` → `User` | 400 |
| DELETE | `/api/me` | yes | `DeleteAccount {code}` → 204 | 400 `INVALID_CODE`, 409 `BALANCES_NOT_SETTLED`, 429 |
| GET | `/api/me/spending` | yes | → `{rows: SpendingRow[], nextCursor}` | 401 |

## Rules and invariants
- Account deletion keeps history: expenses, shares, comments, receipts and activity stay and show "Deleted user".
- The old email is free afterwards; signing in with it creates a fresh account (never the deleted row).
- Balance check covers every group and every non-group friend, per currency (balances in different groups/currencies don't cancel).

## Tests
`Me/meService.test.ts`, `Me/spending.test.ts`, `Me/deleteAccount.test.ts` (anonymisation, activity scrub, rate-limit rows, re-signup, balance blocks, wrong code, CSRF/bearer).

## Gotchas
- Memberships in soft-deleted groups are kept; those groups were settled when deleted (`ponytail:` in `deleteAccount.ts`). The balance check runs with the user locked (`lockUsers`).
- The code is checked but not consumed up front; `deleteAccount` deletes it in its transaction, so a 409 (unsettled) leaves it usable.
- A profile edit refreshes every cached list that shows names (`updateMe` invalidation).

## Known issues
None.
- Deletion also scrubs the name in member activity (`memberName`) and in edit-history notes, and drops the invite cap rows for the address (hunt #62, #73).
