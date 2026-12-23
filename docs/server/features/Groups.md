# Groups (server)

> Groups, members, soft delete/restore, balances per group, and join-by-link invites. Last verified against code: 2026-12-23.

## Files
| Path | Role |
|---|---|
| `apps/web/src/server/features/Groups/handlers.ts` | handlers + `MEMBER_LIMIT`, `JOIN_LIMIT` |
| `.../groupsService.ts` | `listGroups`, `createGroup`, `updateGroup`, `deleteGroup`, `restoreGroup`; re-exports `groupDetail`, `addMember`, `removeMember` |
| `.../groupView.ts` | `groupDetail`, `detailOf` (balances via core `groupBalances`), `summary` (strip debts) |
| `.../membersService.ts` | `addMember`, `removeMember`, `removeMemberIn` |
| `.../invites.ts` | `inviteLink`, `previewInvite`, `joinByInvite` |
| `apps/web/src/app/api/groups/**`, `api/invites/[code]/route.ts` | route wiring |

## How it works
- **List**: my non-deleted groups by name; each built with `detailOf` then `summary` (N queries per group, `ponytail:`).
- **Create**: other `memberIds` must all be my friends (else 422); in a tx insert group (currency = input or my `default_currency`), insert me + others as members, log `group_created`. Returns `GroupDetail` (201).
- **Detail**: `requireMember` (deleted groups included) → members, `loadLedger({groupId})` → `groupBalances(ledger, memberIds, simplifyDebts)` → `memberBalances`, `originalDebts`, `simplifiedDebts`, `myBalances`. A deleted group's ledger is empty, so it shows no balances. `totals` (F-08, detail only, not in `listGroups`): one SQL aggregate per currency over live non-payment expenses: `spentMinor` = Σ amount, `myShareMinor` = Σ my `owed_minor`; `[]` for a deleted group. `recordedPaymentIds` (B-116, detail only): `recordedPayments` (`shared/ledger.ts`) = the newest 20 payments I created in the group, deleted ones too, read after `requireMember` and **before** the ledger, so each is already in the balances (or deleted). Settle up then doesn't take a queued payment with one of those ids off again.
- **Update**: in a tx, `requireMember(lock)`, COALESCE patch of name/type/simplifyDebts/defaultCurrency, log `group_updated {changes}`.
- **Delete / restore**: any member; sets/clears `deleted_at/by`, logs `group_deleted` / `group_restored`. Delete needs a fully settled group: members are locked with `lockUsers(exclusive)`, then any non-zero net → 409 `BALANCE_NOT_ZERO` (a deleted group's debts would leave every balance). The settings page of a deleted group (web and mobile) offers only Restore.
- **Add member** (`membersService.ts`): tx with `requireMember(lock)`. By `userId` → must be me or my friend (422). By email → `findOrInvite` (unknown → `invited` placeholder, name required) and befriend me. Duplicate → 409 `ALREADY_MEMBER`. Logs `member_added`. After commit `sendInvites` mails new placeholders (capped per inviter).
- **Remove member / leave** (`removeMemberIn`): 404 if the group is deleted. Locks the target row `FOR UPDATE NOWAIT`; lock held by an in-flight expense (`55P03`) → 409 `BALANCE_NOT_ZERO` "try again". Target not a member → 404. The target in any settleable debt of the group (core `settleableDebts`: pairwise unless the group simplifies, everyone is at zero, or a pairwise debt involves an ex-member) → 409. Logs `member_removed` visible to members before removal. Any member can remove any other member.
- **Invites** (`invites.ts`): `POST /groups/:id/invite` → `COALESCE(invite_code, gen_random_uuid())`; `PATCH` → always a new code. Member-only, 404 for deleted groups. `GET /invites/:code` → `{groupId, name, memberCount, isMember}`; `POST /invites/:code` → idempotent join (`ON CONFLICT DO NOTHING`), logs `member_added {via: "link"}` only when newly added.

## API / interface
| Method | Path | Input → Output | Errors |
|---|---|---|---|
| GET | `/api/groups` | → `Group[]` | |
| POST | `/api/groups` | `CreateGroup` → 201 `GroupDetail` | 400, 422 non-friend |
| GET | `/api/groups/:id` | → `GroupDetail` | 404 |
| PATCH | `/api/groups/:id` | `UpdateGroup` → `GroupDetail` | 404 |
| DELETE | `/api/groups/:id` | → 204 | 404 |
| POST | `/api/groups/:id/restore` | → `GroupDetail` | 404 |
| POST | `/api/groups/:id/members` | `AddMember` → 201 `GroupDetail` (rate 60/h/user) | 400 name required, 404, 409 `ALREADY_MEMBER`, 422 |
| DELETE | `/api/groups/:id/members/:userId` | → 204 | 404, 409 `BALANCE_NOT_ZERO` |
| POST | `/api/groups/:id/cover` | multipart `file` (≤4 MB, JPEG/PNG/WebP by magic bytes) → 201 `GroupDetail` (rate 30/h/user) | 404 not member or deleted group, 413, 415 |
| DELETE | `/api/groups/:id/cover` | → 204 | 404 |
| GET | `/api/groups/:id/cover` | → image bytes, `private, max-age=31536000, immutable` (the `?v=` in `coverUrl` changes with each photo) | 404 no cover / not member |
| POST / PATCH | `/api/groups/:id/invite` | → `GroupInvite {code, url}` | 404 |
| GET | `/api/invites/:code` | → `InvitePreview` | 404 |
| POST | `/api/invites/:code` | → `{groupId}` (rate 30/h/user) | 404 |

All need auth. Invite codes are uuids, so `route()`'s uuid param check applies.

## Rules and invariants
- Every write runs `requireMember(..., lock=true)` inside its tx, so membership is checked without a TOCTOU gap (`shared/access.ts`).
- Removal requires the member to be in no settleable debt of the group (pairwise when simplify is off, so a zero net is not enough) and no in-flight expense holding the row (`membersService.ts`); the target is locked with `lockUsers` first. Lock order everywhere: row locks (membership `FOR SHARE`/`FOR UPDATE`) first, then advisory `lockUsers`, so writers and balance checks can't deadlock.
- Delete requires every member's balance to be zero (409 `BALANCE_NOT_ZERO`); any member can then delete. Rename, add-member and cover changes 404 on a deleted group.
- Cover photo (`coverService.ts`, F-13): any member. Same storage, size/type rules and save → swap in tx → delete old file after commit order as receipts (`Receipts/receiptsService.ts`, multipart via `readImageUpload`). Each change logs `group_updated` (`payload.changes.cover`) so members refresh; `coverUrl` is in `GROUP_COLS`, so lists and detail both carry it.
- Ex-members with a balance stay in `memberBalances` (core `groupBalances`).
- Invite `url` = `${APP_ORIGIN}/join/<code>`.

## Tests
`groupsService.test.ts` (create, detail debts, list, deleted exclusion, update, add/remove member, in-tx membership), `handlers.test.ts` (status codes, stranger 404), `invites.test.ts` (stable link, join once, reset, non-member), `Payments/recorded.test.ts` (`recordedPaymentIds`, read before the balances). Also `server/security/authz*.test.ts`, `audit/removedMember.test.ts`.

## Gotchas
- Create group is rate-limited: 60 per user per hour (`CREATE_LIMIT`).
- `setDeleted` is a no-op (no activity, no ping) when the group is already in that state.

## Known issues
F-01, F-08, F-09.

- Lock order (hunt #59): user advisory locks before row locks. Member removal holds rows, so it only *tries* the user lock; busy → 409 `BALANCE_NOT_ZERO` "being saved; try again".
- Group detail `members` leaves out deleted accounts (hunt #63); `memberBalances` still has their zero rows.
