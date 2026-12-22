# api-groups-id: API route `/api/groups/[id]` (GET, PATCH, DELETE)

### [high] Ex-member with zero net but open pairwise debts leaves unpayable "suggested payments" when simplify is off (the default)
- Where: apps/web/src/server/features/Groups/membersService.ts:73-76 (net-only removal check) with packages/core/src/balances.ts:64-74 (originalDebts is pairwise); shown by GET via apps/web/src/server/features/Groups/groupView.ts:30-43 and web GroupBalances.tsx:18
- Trigger: simplify off. B pays 10 for A, C pays 10 for B (A owes B, B owes C, B's net is 0). B leaves or is removed (allowed; same for account deletion). GET still returns debts A->B and B->C.
- Impact: web shows "A owes Former member" (mobile "Someone"); settling either is rejected (B is not a member), and A->C is refused as overpayment because requireOwed only accepts direct debts. A and C cannot settle, so neither can leave and the group cannot be deleted, until someone turns on Simplify debts. B is absent from memberBalances and members.
- Confidence: high
- Fix idea: in groupBalances, when debts involve a non-member (or removal would leave them), fall back to net-based simplified debts; or block removal while originalDebts involve the user.

### [medium] Mobile settings of a deleted group still offers rename, type, currency, members, add and leave
- Where: apps/mobile/src/features/groups/GroupSettingsScreen.tsx:66-76, 92-126, 140-141 (only cover, invite link and delete are gated on `deletedAt`)
- Trigger: open settings of a deleted group (from its detail screen) and change the name, type or currency (PATCH), or add/remove a member.
- Impact: every one returns 404 "Not found". docs/server/features/Groups.md says a deleted group's settings (web and mobile) offers only Restore; web does, mobile does not.
- Confidence: high
- Fix idea: when `group.deletedAt`, render only balances and Restore.

### [medium] Web "Save changes" sends all of name, type and currency, silently reverting another member's newer change
- Where: apps/web/src/views/GroupSettingsView.tsx:38-40, 63
- Trigger: A has settings open with a stale copy (ping lost or realtime off); B changes the default currency; A edits only the name and saves. The PATCH carries the old currency. (If A's cache does refresh, the `key` at line 105 remounts the form and discards A's typed edit instead.)
- Impact: B's change is overwritten without notice (activity logs it as A's change), or A's in-progress edit vanishes.
- Confidence: high
- Fix idea: send only the fields that differ from `g`.

### [low] Web settings error message is never cleared and survives later successful actions
- Where: apps/web/src/views/GroupSettingsView.tsx:77, 83, 87-97, 158 (`setError(null)` is never called); message override at line 33
- Trigger: click Delete group while unsettled (error set), settle up (or just retry after a transient failure), delete again successfully.
- Impact: the deleted-group card shows "This group was deleted" together with the stale "Settle up first: their balance in this group isn't zero." The override also replaces the server's text for delete and leave with "their balance" (wrong subject), and hides "an expense is being saved; try again".
- Confidence: high
- Fix idea: `setError(null)` at the start of each action; use the server message for BALANCE_NOT_ZERO.

### [low] Mobile settings shows the oldest failed mutation's error, not the latest
- Where: apps/mobile/src/features/groups/GroupSettingsScreen.tsx:40, 130
- Trigger: add by email fails (e.g. name required), then tap Delete group with balances outstanding. `add.error ?? ... ?? del.error` still yields the add error.
- Impact: the delete (or rename/restore) failure is invisible; the user sees an unrelated message and nothing happens. A stale error also stays after later successes of other actions.
- Confidence: high
- Fix idea: reset the other mutations before each action, or keep one "last error" state.

### [low] Toggling simplify off after settling via simplified payments resurrects debts while everyone shows "settled up"
- Where: packages/core/src/balances.ts:72-73; PATCH simplifyDebts, apps/web/src/server/features/Groups/groupsService.ts:74-84
- Trigger: simplify on; A owes B, B owes C; A pays C (the suggestion). PATCH `{simplifyDebts:false}`.
- Impact: memberBalances are empty ("settled up") but suggested payments list A->B, B->C, C->A, and they are accepted by requireOwed, so recording one creates a real new imbalance. The group can also be deleted while showing these.
- Confidence: medium (follows from the math; arguably inherent to unsimplified display)
- Fix idea: return no debts for a currency whose nets are all zero.

### [low] Update does not lock the group row, so it can apply after a concurrent delete
- Where: apps/web/src/server/features/Groups/groupsService.ts:73-84 (`requireMember` locks only the membership row `FOR SHARE OF m`; the UPDATE has no `deleted_at IS NULL`)
- Trigger: PATCH reads deletedAt = null, DELETE commits, then the PATCH UPDATE runs.
- Impact: a deleted group is renamed/changed and a `group_updated` activity is logged after `group_deleted`; the PATCH returns 200 instead of 404. Same pattern in addMember.
- Confidence: high
- Fix idea: add `AND deleted_at IS NULL` to the UPDATE and 404 on rowCount 0.

### [low] Web "Group updated" toast is likely lost after saving details
- Where: apps/web/src/views/GroupSettingsView.tsx:63, 105
- Trigger: save a new name. The mutation's `onSuccess` awaits all `money` invalidations; the group refetch usually lands before the slower ones, changes `Details`' key and remounts it, so the per-`mutate` callback is dropped.
- Impact: no success feedback.
- Confidence: medium
- Fix idea: move the toast/update hook to the parent, or drop name/type/currency from the key.

### [low] Mobile group name inputs have no maxLength
- Where: apps/mobile/src/features/groups/GroupSettingsScreen.tsx:64, 119
- Trigger: rename the group to more than 100 characters (or add a member with a longer name).
- Impact: server 400 shown only as "Invalid request".
- Confidence: high
- Fix idea: `maxLength={100}` on both inputs.

### [low] Web group page and settings replace cached data with a full error screen on a failed background refetch
- Where: apps/web/src/views/GroupView.tsx:37; apps/web/src/views/GroupSettingsView.tsx:80
- Trigger: group already loaded, a later refetch of GET /api/groups/:id fails (5xx, network blip).
- Impact: the page is swapped for ErrorState and unsaved settings edits are lost, although cached data exists (mobile keeps showing it).
- Confidence: high
- Fix idea: show ErrorState only when `!q.data`.
