# shared (server helpers)

> Cross-feature helpers: access checks, activity logging, idempotent creates, ledger loading, user lookups. Last verified against code: 2026-12-22.

## Files
| Path | Role |
|---|---|
| `apps/web/src/server/features/shared/access.ts` | `visibleTo`, `GroupRow`, `GROUP_COLS`, `requireMember`, `memberIds`, `areFriends`, `friendsAmong`, `befriend` |
| `.../activity.ts` | `logActivity` |
| `.../idempotent.ts` | `alreadyCreated` |
| `.../ledger.ts` | `LedgerRow`, `loadLedger`, `money`, `debt` |
| `.../users.ts` | `USER_COLS`, `PUBLIC_COLS`, `publicUsers`, `findOrInvite` |
| `.../sync.test.ts` | tests for idempotent creates and realtime pings |

## API / interface
### access.ts
- `visibleTo(n)` → SQL predicate on alias `e`: share for user `$n` or current member of `e.group_id`.
- `requireMember(db, groupId, userId, lock=false)` → `GroupRow` (deleted groups included) or 404; `lock` adds `FOR SHARE OF m`.
- `memberIds(db, groupId)` → ids ordered.
- `areFriends(db, a, b)`, `friendsAmong(db, userId, ids)` → `Set`, `befriend(db, a, b)` → true if created (self → false).

### activity.ts
- `logActivity(db, {actorId, type, groupId?, expenseId?, payload?, visibleTo})`: insert with `visible_to` = unique(actor ∪ visibleTo), payload via bigint-safe `stringify`, then `notify(users)`.

### idempotent.ts
- `alreadyCreated(db, "expenses"|"comments", id?, me)` → false (no id / not found), true (exists and owner = me), or throws 409 `ID_TAKEN` (owner ≠ me). Owner column: `created_by` for expenses, `user_id` for comments.

### ledger.ts
- `loadLedger(db, {groupId} | {userId})` → `LedgerRow[] {groupId, currencyCode, shares}`: non-deleted expenses not in deleted groups; for `userId`, every expense I have a share in.
- `money(m)`, `debt(d)` → wire shapes with string amounts.

### users.ts
- `USER_COLS` (incl. `defaultCurrency`), `PUBLIC_COLS = "id, name, status"` (other people's emails are never returned; only `/me` has yours).
- `lockUsers(c, ids, exclusive)`: per-user advisory locks, sorted. Balance-moving writes take them shared (after their membership locks); balance checks (remove member, delete group, remove friend, delete account) take them exclusive, so a check always sees in-flight writes.
- `canSeeUser(db, me, other)`: friends, or sharing a live group or a live expense (friend page, `?friendId=`, add friend by id).
- `createOnce(..., matches?)`: idempotent create by client id; a repeat, or a send that lost a concurrent race, returns the existing row. `matches` false (same id, different fields; expenses and payments) → 409 `ID_TAKEN`.
- `publicUsers(db, ids)` → sorted by name, id.
- `findOrInvite(db, email, name?, invited?)` → existing user; `deleted` → 422; unknown + no name → 400; unknown + name → new `invited` user, pushed to `invited` for mailing after commit.

## Rules and invariants
- Authorisation failures are 404, not 403 (existence never leaks).
- Call `requireMember(…, true)` inside the write transaction, never before it.
- Invite mails are sent only after the creating transaction commits (`mail/invite.ts` `sendInvites`).
- `withTx` always releases its client; after-commit callbacks run one by one and a failing one only logs (the commit already happened). Pool `connectionTimeoutMillis` 10 s.

## Tests
`shared/sync.test.ts`; the helpers are covered through every feature's tests and `server/security/authz*.test.ts`.

## Gotchas
- `logActivity` pings through `afterCommit` (`db/client.ts`): only once the transaction commits, never on rollback.
- `FRIEND_IDS` (access.ts) is the one friend-ids subquery (`friendsService`, `importService`); `friendsAmong` filters to given ids. `pair(a, b)` orders a friendship pair.

## Known issues
None.
