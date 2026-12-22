# api-group-member-remove: DELETE /api/groups/[id]/members/[userId]

All paths are under /Users/manaskushwaha/Desktop/projects/Splitwise/. Traced in code; nothing was run against a database.

### [critical] An upper-case userId bypasses the zero-balance check on remove/leave
- Where: apps/web/src/server/http/route.ts:138 (params passed through raw), packages/validator/src/common.ts:6 (`UUID_RE` has `/i`), apps/web/src/server/features/Groups/membersService.ts:62-65, apps/web/src/server/features/shared/access.ts:136 (`lockUsers`)
- Trigger: any member calls `DELETE /api/groups/<g>/members/<USERID IN UPPER CASE>` (own id to leave, or another member's) while that user owes or is owed money.
- Impact: the SQL `FOR UPDATE` and `DELETE` compare as `uuid` and match, but `nets.get(userId)` is a case-sensitive JS Map lookup against lower-case ids from Postgres, so it returns undefined and the member is removed with a non-zero balance (204). A debtor can walk out of a debt that then cannot be settled. The advisory lock also hashes the upper-case text, so it no longer excludes in-flight expense edits/deletes of that user.
- Confidence: high
- Fix idea: lower-case path params once in `route()` (`params[k] = v.toLowerCase()`), which fixes every route.

### [high] A member with net zero but open pairwise debts can be removed, leaving debts nobody can settle
- Where: apps/web/src/server/features/Groups/membersService.ts:62-63; apps/web/src/server/features/Payments/paymentsService.ts:69-74; packages/core/src/balances.ts (`originalDebts`)
- Trigger: simplify debts off (the default). B paid 10 for A, and A paid 10 for C. Nets: B +10, A 0, C -10. Remove A (or A leaves): allowed, 204.
- Impact: the group still shows "A owes B" and "C owes A" (A as "Former member"). Settling either returns 422 (A is not a member). C paying B returns 422 OVERPAYMENT because there is no direct C to B debt. Friend balances with A stay non-zero, so B and C cannot remove A as a friend. The only way out is turning on simplify debts (or re-adding A, impossible if A then deletes the account, since `deleteAccount` also checks only the net).
- Confidence: high
- Fix idea: refuse removal while the target appears in any `originalDebts` row (pairwise), or let `requireOwed` always accept the simplified debts once a participant of an original debt has left.

### [medium] The last member leaving leaves an orphan group that its invite link still opens
- Where: apps/web/src/server/features/Groups/membersService.ts:65 (no empty-group handling; compare Me/deleteAccount.ts:36-40), Groups/invites.ts:38-43
- Trigger: the only remaining member uses Leave group.
- Impact: the group stays live with zero members. Nobody can see, delete or restore it, and anyone holding an old invite link can join and read its whole history. The web confirm ("Someone in the group can add you back", apps/web/src/views/GroupSettingsView.tsx) is false in this case. `deleteAccount` handles exactly this; leave does not.
- Confidence: high
- Fix idea: move deleteAccount's "soft-delete if no members left" UPDATE into `removeMemberIn`.

### [medium] Activity wording for remove/leave has no names and no "left" case
- Where: packages/core/src/activity.ts:21,37; apps/web/src/server/features/Groups/membersService.ts:66
- Trigger: any removal or leave. The payload is only `{userId}`, and clients resolve names from the members of their current groups.
- Impact: others see "X removed someone from Goa" (the removed person is no longer a member). The removed person sees "X removed you from a group" (they can no longer resolve the group name). Leaving reads "You removed you from Goa" / "Priya removed someone from Goa". The dashboard rail passes no name lookup at all.
- Confidence: high
- Fix idea: put `memberName` and `groupName` in the payload and return "X left G" when `userId === actor.id`.

### [low] Lock contention is reported as BALANCE_NOT_ZERO, and web replaces the message with "settle up"
- Where: apps/web/src/server/features/Groups/membersService.ts:56-58; apps/web/src/views/GroupSettingsView.tsx (`msg`)
- Trigger: remove a settled member while any transaction holds their membership row `FOR SHARE` (they are renaming the group, adding a member, removing someone, or saving an expense).
- Impact: web shows "Settle up first: their balance in this group isn't zero." although the balance is zero (also when leaving, where "their" means yourself).
- Confidence: high
- Fix idea: have web show the server message (or use a separate BUSY code).

### [low] Mobile settings of a deleted group still offers Leave, Remove and Add, which all return 404
- Where: apps/mobile/src/features/groups/GroupSettingsScreen.tsx (Members list, "Add a friend", "Add by email", `group-leave` are not gated on `group.deletedAt`)
- Trigger: open settings of a deleted group on mobile and tap Leave or the X on a member.
- Impact: "Not found" error. Contradicts docs/server/features/Groups.md ("settings page of a deleted group (web and mobile) offers only Restore"). Rename, type and currency controls are also shown.
- Confidence: high
- Fix idea: render only the Restore card when `group.deletedAt`, as web does.

### [low] Mobile hides Remove for "Deleted user" members
- Where: apps/mobile/src/features/groups/GroupSettingsScreen.tsx (`m.status === "deleted" ? null`)
- Trigger: a group is deleted, a member deletes their account (membership is kept), then the group is restored.
- Impact: the ghost member cannot be removed from the phone, although the server and web allow it.
- Confidence: high
- Fix idea: drop the `status === "deleted"` condition from the trailing button.

### [low] Web flashes "Not found" after leaving a group
- Where: apps/web/src/views/GroupSettingsView.tsx (`isApiError(q.error, "NOT_FOUND")`), packages/api-client/src/react/mutations.ts (`removeMember` awaits `money` invalidation before the per-call `onSuccess`)
- Trigger: Leave group on web. The invalidation refetches the still-mounted group query, which now returns 404, before `router.push("/groups")` runs.
- Impact: the NotFound page appears briefly before the redirect (longer on a slow network, as the other invalidated queries are awaited too).
- Confidence: medium
- Fix idea: for a self-leave, navigate first or `removeQueries` for that group instead of refetching it.

### [low] Removal can slip through while the group is being deleted
- Where: apps/web/src/server/features/Groups/membersService.ts:51 (deletedAt read before the lock at :61, never re-checked)
- Trigger: A deletes the group while B removes C; B's transaction waits on C's advisory lock until the delete commits.
- Impact: C is removed from a now-deleted group (the docs say 404) with an empty ledger passing the check, so C can no longer restore it.
- Confidence: high
- Fix idea: call `requireMember` again after `lockUsers` (as `lockEligible` does).

### [low] Removing a user while they delete their account can deadlock (500)
- Where: apps/web/src/server/features/Me/deleteAccount.ts:19 (advisory lock first) vs Groups/membersService.ts:54-61 (row lock first)
- Trigger: X deletes their account while another member removes X: the removal holds X's row `FOR UPDATE` and waits for X's advisory lock; deleteAccount holds that lock and then blocks on `requireMember(... FOR SHARE)` for the same row.
- Impact: Postgres aborts one side with 40P01, which maps to a 500. No data damage.
- Confidence: medium
- Fix idea: in `deleteAccount`, lock the membership rows before `lockUsers`, or map 40P01 to a retryable 409.
