# Me (server)

> The signed-in user's profile, spending rows, and account deletion. Last verified against code: 2026-12-18.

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
- **GET /me/spending**: my `owed_minor` for every non-deleted, non-payment expense where owed > 0, excluding deleted groups, oldest first. Aggregated on the device with core `summarizeSpending` (`ponytail:` unpaged).
- **DELETE /me** `{code}` (code obtained via `POST /auth/start` with my own email):
  1. `guardCode(user.email, () => checkCode(...))`: same daily wrong-guess cap as sign-in; wrong → 400 `INVALID_CODE`. The code is consumed here.
  2. `deleteAccount` in one tx: lock my user row; load my ledger; any non-zero group net, or any non-group per-friend balance → 409 `BALANCES_NOT_SETTLED`.
  3. Leave every non-deleted group (`removeMemberIn`), delete friendships, sessions, my rate-limit keys (`code-fail:<email>`, `auth-code-email:<email>`) and email codes; rename `friend_added` payload names to "Deleted user"; set `name = 'Deleted user'`, `email = 'deleted+<id>@invalid'`, `status = 'deleted'`.
  4. 204 with a clearing `Set-Cookie`.

## API / interface
| Method | Path | Auth | Input → Output | Errors |
|---|---|---|---|---|
| GET | `/api/me` | yes | → `User` | 401 |
| PATCH | `/api/me` | yes | `UpdateMe {name?, defaultCurrency?}` → `User` | 400 |
| DELETE | `/api/me` | yes | `DeleteAccount {code}` → 204 | 400 `INVALID_CODE`, 409 `BALANCES_NOT_SETTLED`, 429 |
| GET | `/api/me/spending` | yes | → `{rows: SpendingRow[]}` | 401 |

## Rules and invariants
- Account deletion keeps history: expenses, shares, comments, receipts and activity stay and show "Deleted user".
- The old email is free afterwards; signing in with it creates a fresh account (never the deleted row).
- Balance check covers every group and every non-group friend, per currency (balances in different groups/currencies don't cancel).

## Tests
`Me/meService.test.ts`, `Me/spending.test.ts`, `Me/deleteAccount.test.ts` (anonymisation, activity scrub, rate-limit rows, re-signup, balance blocks, wrong code, CSRF/bearer).

## Gotchas
- Memberships in soft-deleted groups are kept and their ledger ignored (`ponytail:` in `deleteAccount.ts`; B-11).
- The code is burned before the balance check, so a blocked deletion needs a new code (B-30).
- Profile edits don't refresh cached names elsewhere (B-27).

## Known issues
B-11, B-27, B-30, T-07 (spending unpaged), U-10.
