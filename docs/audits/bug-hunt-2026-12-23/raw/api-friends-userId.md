# api-friends-userId: GET/DELETE /api/friends/[userId]

Paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise.

### [high] Friend detail keeps pairwise group debts after the group nets are zero; after someone leaves they can never be settled and Remove friend is 409 forever
- Where: apps/web/src/server/features/Friends/friendsService.ts:59-61,85 (per-expense pairwise balance) vs apps/web/src/server/features/Groups/membersService.ts (removeMemberIn checks group nets only) and apps/web/src/server/features/Me/deleteAccount.ts:21-26 (same, nets only)
- Trigger: group of A, B, C. A pays 10 wholly for B; B pays 10 wholly for C; simplify on, C pays A 10 (accepted as the suggested debt). Every group net is 0 and the group shows "settled". (With simplify off, A/B/C paying for each other in a circle does the same.) GET /api/friends/B as A still returns +10 in that group. B now leaves the group or deletes the account (both allowed, nets are 0).
- Impact: A's friend page, /friends and Home totals show B owing 10 permanently. Settle up fails (B is no longer a group member: 422; deleted user: Settle is hidden), DELETE /api/friends/B returns BALANCE_NOT_ZERO forever, and the group row can 404 for whichever side left. While both are still members, the friend page also offers to "settle" the phantom debt, which creates a real opposite group balance. The difference from the simplified list is documented as by design (docs/architecture/money-and-splits.md:74); the unsettleable and unremovable outcome is not. Only workaround: delete the whole group.
- Confidence: high (traced through friendBalances, requireOwed, removeMemberIn)
- Fix idea: in friendBalances' callers, drop a group's pairwise amounts for a pair when either party's net in that group/currency is zero (or derive per-group friend balances from the group's own debt list).

### [medium] Friend page of a non-friend co-member shows Remove friend / Add expense that always fail, and offers no way to add them
- Where: apps/web/src/server/features/Friends/friendsService.ts:54-78 (no friendship flag in FriendDetail), apps/web/src/views/FriendView.tsx:57,75-90, apps/mobile/src/features/friends/FriendDetailScreen.tsx:27-33,62-64
- Trigger: A and B share a group but are not friends (e.g. both joined by invite link); open /friends/B (from Home/balances).
- Impact: GET returns 200 (B-10), so both apps render a normal friend page. Remove friend answers 404 "Not found". Add expense: web prefills B and the save is 422 "Everyone in the expense must be your friend"; mobile opens the form with B silently missing (peopleFor only knows friends, apps/mobile/src/features/expenses/usePeople.ts:17). Web's "Add as friend" page (NotAFriend) is now unreachable for co-members because it only renders on 404.
- Confidence: high
- Fix idea: return `isFriend` in FriendDetail; when false show "Add as friend" (POST {userId}) and hide Remove and non-group Add expense.

### [low] Uppercase user id in the URL reports "settled up" and cannot be removed
- Where: packages/validator/src/common.ts:6 (UUID_RE is case-insensitive), apps/web/src/server/features/Friends/friendsService.ts:61,77,83, apps/web/src/server/features/shared/access.ts `pair`
- Trigger: GET /api/friends/<FRIEND-ID-IN-UPPERCASE> while that friend owes money (hand-edited URL or external link).
- Impact: SQL matches (uuid type) so the page loads, but the JS `.get(friendId)` misses: balances [] and group balances empty. DELETE compares strings in `pair()` with the wrong order and returns 404 for an existing friend.
- Confidence: high
- Fix idea: lowercase path params in route() after the UUID check.

### [low] Two concurrent removes log friend_removed twice
- Where: apps/web/src/server/features/Friends/friendsService.ts:83-88
- Trigger: both friends (or two devices) press Remove at once; both pass areFriends before lockUsers, the second waits, then deletes 0 rows.
- Impact: second call returns 204 and writes a duplicate activity plus realtime ping.
- Confidence: high
- Fix idea: log only when the DELETE's rowCount is 1 (else throw notFound).

### [low] Remove friend while offline gives no feedback
- Where: packages/api-client/src/react/mutations.ts:50 (plain mutation, default networkMode), apps/mobile/src/features/friends/FriendDetailScreen.tsx:31, apps/web/src/views/FriendView.tsx:59-63
- Trigger: offline, confirm Remove friend.
- Impact: the mutation pauses silently (no toast, spinner or error), can be queued repeatedly, is lost if the app closes, or fires later without notice.
- Confidence: medium
- Fix idea: set networkMode "always" on non-queued mutations so they fail at once with the network error.
