# Friends (server)

> Friendships (unordered pairs), per-friend balances and the friend detail breakdown. Last verified against code: 2026-12-18.

## Files
| Path | Role |
|---|---|
| `apps/web/src/server/features/Friends/handlers.ts` | `list`, `add` (201), `get`, `remove`; `ADD_LIMIT` 60/h/user |
| `.../friendsService.ts` | `balancesWith`, `listFriends`, `addFriend`, `getFriend`, `removeFriend` |
| `apps/web/src/server/features/shared/access.ts` | `areFriends`, `friendsAmong`, `befriend` |
| `apps/web/src/app/api/friends/route.ts`, `[userId]/route.ts` | wiring |

## How it works
- **balancesWith(me)**: `loadLedger({userId: me})` → core `friendBalances` → `Map<userId, Money[]>` (+ = they owe me), across groups and non-group.
- **List**: users in my friendships, by name, each with `balances`.
- **Add**: tx → `findOrInvite(email, name?)` (unknown email → `invited` placeholder; no name → 400; deleted account → 422) → self → 400 → `befriend` (exists → 409 `ALREADY_FRIENDS`) → log `friend_added {userId, name}`. After commit `sendInvites` mails new placeholders.
- **Get**: must be a friend (404). Returns total balances plus `groups[]`: every non-deleted group we're both in, plus any group with a non-zero balance between us, plus a `{groupId: null}` row for non-group balances.
- **Remove**: must be friends (404); any balance → 409 `BALANCE_NOT_ZERO`; else delete the pair and log `friend_removed`.
- Friendships are also created implicitly: non-group expenses befriend all participants (`Expenses/expenseWrite.ts` `writeExpense`), adding a member by email befriends the adder (`Groups/membersService.ts`).

## API / interface
| Method | Path | Auth | Input → Output | Errors |
|---|---|---|---|---|
| GET | `/api/friends` | yes | → `Friend[]` | |
| POST | `/api/friends` | yes | `AddFriend {email, name?}` → 201 `Friend` | 400, 409 `ALREADY_FRIENDS`, 422, 429 |
| GET | `/api/friends/:userId` | yes | → `FriendDetail` | 404 |
| DELETE | `/api/friends/:userId` | yes | → 204 | 404, 409 `BALANCE_NOT_ZERO` |

## Rules and invariants
- One row per pair, `user_low < user_high` (DB CHECK); code orders ids with `pair()`.
- Removal requires zero balance in every currency and every context.
- Non-group expenses may only include my friends (`checkEligibility`).

## Tests
`Friends/friendsService.test.ts`: list order and balances, add (existing, invited, self, duplicate), detail breakdown, remove with/without balance, route codes.

## Gotchas
- Group co-members who aren't friends show on `/balances` but `/friends/:id` 404s (B-10).
- `removeFriend` checks the balance before its tx (B-12).
- The friend-ids SQL is duplicated in three places (C-06).

## Known issues
B-10, B-12, C-06, F-03, F-07, U-01, U-20.
