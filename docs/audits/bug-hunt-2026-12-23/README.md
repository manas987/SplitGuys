# Route-by-route bug hunt, 2026-12-23

Last verified: 2026-12-23

84 read-only agents, one scope each: 30 API routes, 18 web pages, 21 mobile routes and 15 cross-cutting areas (money, balances, offline queue, live sync, auth, DB, permissions, mail, UI kits, config).

- Raw reports: [raw/](raw/), one file per scope.
- Per-scope counts: [counts.md](counts.md).
- Raw totals: 4 critical, 55 high, 201 medium, 367 low. Many are the same bug seen from several routes.
- Below, the critical and high findings are merged into **23 unique issues** (3 critical, 20 high).

✅ = confirmed by reading the code myself. Every other entry is traced by its agent with high confidence but not yet re-checked.

## Critical

| # | Issue | Where | Found by |
|---|---|---|---|
| C1 ✅ | An upper-case user ID skips the zero-balance check, so a member can be removed or leave with a debt that can then never be settled. The same applies to removing a friend. | `server/http/route.ts:130` (`UUID_RE` is `/i`, params passed raw) + `Groups/membersService.ts:65` (`nets.get(userId)` is case-sensitive) | api-group-member-remove, x-authz-matrix |
| C2 ✅ | Mobile edit: change the group or friends, then change back, and Save writes the other group's split or drops a person. | `mobile/features/expenses/ExpenseFormScreen.tsx:62` (early return when the key matches the first key keeps the rebuilt form) | m-expense-edit, x-expense-form |
| C3 | Mobile login loop. If the session expires while a write is queued, the write is resent before the new token is stored. It gets a 401, which signs you out again and clears the new token. | `api-client/react/mutations.ts:26`, `mobile/features/auth/AuthForm.tsx:54` | x-auth-sessions (reproduced in a unit test) |

## High: money and ledger

| # | Issue | Found by |
|---|---|---|
| H1 ✅ | **Stranded pairwise debts.** Remove, leave and account deletion check only the *net* balance. With simplify off (the default), someone at net zero can still owe or be owed one-to-one; once they're gone those debts can never be paid, and "Remove friend" fails with 409 forever. | api-group-member-remove, api-groups-id, api-me, api-payments, api-friends-userId, web-friend-detail, m-group-settings, x-balances-simplify, x-account-lifecycle, x-authz-matrix |
| H2 ✅ | **Double payment in simplified groups.** After the suggested payment, `/balances` and the payment cap still accept the old direct debt, so the same money can be paid twice. On web, "Settle" on a debt between two other members says "already settled". | api-balances, api-payments, x-balances-simplify, web-group-detail |
| H3 | A zero share lets you create a non-group expense between two friends that you're not part of, and the API then answers 404. | api-expenses, x-authz-matrix |
| H4 | Web dashboard: adding a person while tapping another chip leaves a hidden participant who still gets charged. | web-dashboard |
| H5 | Mobile new expense: switching to a group that hasn't loaded yet saves to the previous group or friends. | m-expense-new |

## High: offline queue and sync

| # | Issue | Found by |
|---|---|---|
| H6 ✅ | **A rejected write can never be dismissed.** The row stays locked for good (it can't be opened, edited or deleted), Retry repeats the 409, and the reason isn't shown. | web-expenses, web-group-detail, web-friend-detail, x-web-shared-ui, m-expenses-list, m-group-detail, m-friend-detail, m-settle, m-expense-edit, x-offline-queue |
| H7 | A second edit made before the first has synced silently reverts the first. | m-expense-edit, m-expense-detail, x-expense-form |
| H8 | Signing back in as the same person after an expired session drops every queued write. | api-auth-verify, x-auth-sessions, x-api-client-core, x-offline-queue |
| H9 | **Delete account confirmed offline** is queued and runs later, even after the user cancels (web and mobile). Offline, other group settings actions also hang and then run later. | web-account, m-account, m-group-settings |
| H10 | A failed refetch removes that query from persisted storage, so the cached data disappears offline. | x-offline-queue |
| H11 | Web dashboard: rejected or queued writes don't show there at all. | web-dashboard |

## High: Splitwise import

| # | Issue | Found by |
|---|---|---|
| H12 | Rows in an unsupported currency are dropped, yet the preview says "balances will match Splitwise exactly". | api-import-preview, api-import-splitwise, web-import |
| H13 | Denial of service: a crafted CSV under 2 MB can hang the server (no people cap, cost of rows × people), and an amount regex is quadratic. | api-import-preview |

## High: UI, platform, privacy

| # | Issue | Found by |
|---|---|---|
| H14 ✅ | Android App Links won't verify for Play installs: `assetlinks.json` lists only the upload key, not Play's app-signing key. | m-join, x-mobile-config |
| H15 | Web/mobile: the friend page opens for non-friends and deleted accounts, and "Add as friend" can't be reached. | web-friend-detail |
| H16 | Landing: an invisible ledger layer covers the "Start a group" button and swallows clicks. | web-landing |
| H17 | Web Activity: a failed "load more" or background refetch replaces the whole feed with an error. | web-activity |
| H18 | Mobile Home: a long list in one section squeezes the other section. | m-home |
| H19 | Mobile login: a failed "Send a new code" shows no error, and a rate-limited resend silently disables Sign in. | m-login |
| H20 | Privacy: web receipt and cover uploads keep their EXIF/GPS data, which every group member can download, and the privacy policy doesn't mention it. | web-privacy |

## Suggested fix order

1. C1, C2, C3: one-line or small fixes with big impact.
2. H1 and H2: the ledger rules. They need one decision: either block leaving or deletion while any pairwise debt exists, or always settle on simplified debts.
3. H6–H9: offline queue (a dismiss action, merging queued edits, keeping the queue across re-login, not queueing account deletion).
4. H12–H13: import.
5. H14: add Play's app-signing SHA-256 to `assetlinks.json` (from Play Console → App integrity).
6. The rest, then medium and low findings scope by scope from `raw/`.
