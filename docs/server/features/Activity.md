# Activity (server)

> The activity feed: every logged write, visible to a snapshot of users, with "my effect". Last verified against code: 2026-12-23.

## Files
| Path | Role |
|---|---|
| `apps/web/src/server/features/Activity/handlers.ts` | `list` |
| `.../activityService.ts` | `listActivity`, `myEffect` |
| `apps/web/src/server/features/shared/activity.ts` | `logActivity` (writer, used by every feature) |
| `apps/web/src/app/api/activity/route.ts` | `GET` with `PageQuery` |

## How it works
1. Writers call `logActivity(db, {actorId, type, groupId?, expenseId?, payload?, visibleTo})` inside their tx. `visible_to` = unique(actor ∪ visibleTo), stored as a snapshot; then `notify(users)` pings them after the response.
2. Expense events use `logExpenseActivity` (`Expenses/expenseWrite.ts`): payload `{description, amountMinor, currencyCode, netByUser}` (+ `prevNetByUser` on same-currency edits, + `content` for comments); visible to share holders ∪ current members ∪ extra (old share holders on edit).
3. `listActivity(me, {limit, cursor})`: `visible_to @> ARRAY[me]`, ordered `created_at DESC, id DESC`, keyset cursor on `created_at::text` (microseconds kept) + id; actor joined as `PublicUser`.
4. `myEffect` (`activityService.ts`): from `netByUser[me]`; `expense_deleted` negates it; `expense_updated` shows `net − prev` (null when no `prevNetByUser`); zero → null. Clients word edits/deletes as a balance change ("+$5.00 to your balance", core `activityEffect`), creates as "You get back"/"You owe", payments as paid/received.

## API / interface
| Method | Path | Auth | Input → Output | Errors |
|---|---|---|---|---|
| GET | `/api/activity` | yes | `PageQuery {limit 1..50, cursor?}` → `Page<Activity>` | 400 bad cursor, 401 |

Activity types and payloads written:
| Type | Writer | Payload |
|---|---|---|
| `expense_created/updated/deleted/restored`, `payment_created`, `comment_created` | `logExpenseActivity` | see above |
| `group_created` | `createGroup` | `{name}` |
| `group_updated` | `updateGroup` | `{changes}` |
| `group_deleted/restored` | `setDeleted` | `{name}` |
| `member_added` | `addMember`, `joinByInvite` | `{userId}` (+ `via: "link"`) |
| `member_removed` | `removeMemberIn` | `{userId}` |
| `friend_added` | `addFriend` | `{userId, name}` |
| `friend_removed` | `removeFriend` | `{userId}` |
| (import) | `Import/importService.ts` | see [Import.md](Import.md) |

## Rules and invariants
- `visible_to` is never recomputed: people removed later still see old entries; people added later don't see earlier ones.
- `friend_added` is the only payload that snapshots a name; account deletion rewrites it to "Deleted user" (`Me/deleteAccount.ts`).
- Money in payloads is strings (`stringify`).

## Tests
`Activity/activityService.test.ts` (visibility, order, `myEffect`, pagination, route codes). `server/security/audit/cursor.test.ts` covers tampered cursors.

## Gotchas
- Comment deletes, receipt changes and profile edits log nothing (no ping).
- Pings wait for COMMIT (`afterCommit`); a rolled-back write pings nobody.
- A CSV import logs one `group_created` with `payload.imported = {expenses, payments}` ("… imported X from Splitwise · 3 expenses, 1 payment").

## Known issues
None.
