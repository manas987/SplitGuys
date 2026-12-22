# m-group-settings: Mobile route apps/mobile/src/app/groups/[id]/settings.tsx

Full re-audit (supersedes the earlier partial report). G = apps/mobile/src/features/groups/GroupSettingsScreen.tsx.

### [high] A member with zero net but open pairwise debts can leave, stranding those debts on "Someone"
- Where: apps/web/src/server/features/Groups/membersService.ts:63-64 (checks net only); packages/core/src/balances.ts:58-59; apps/mobile/src/features/groups/GroupBalances.tsx:15,30-44
- Trigger: simplify off (the default, migration 0007). B pays 10 for A, C pays 10 for B. B's net is 0, so Leave or Remove succeeds.
- Impact: Suggested payments show "A owes Someone" and "Someone owes C". Recording either is refused because B is not a member (paymentsService.ts:38, expenseWrite.ts:78). A (-10) and C (+10) are offered no payment between themselves, so A cannot leave and the group cannot be deleted until someone turns Simplify on. The group screen shows the same "You owe Someone".
- Confidence: high
- Fix idea: on removal, also refuse if the member appears in any original debt while simplify is off (or derive debts from nets once a party has left).

### [high] Offline, every settings action hangs silently and then runs later
- Where: packages/api-client/src/react/offline.ts:23-31 (no mutation defaults), :34 (group writes are not queued); G:48, 96, 108, 116, 134, 136, 140
- Trigger: go offline and tap Delete, Leave, Remove member, a type chip or Restore. React Query's default networkMode "online" pauses the mutation.
- Impact: no error, no offline banner on this screen, nothing seems to happen. Rename, Add member, cover and Share link spin indefinitely. When the connection returns, the paused writes (including delete, leave and remove) execute, possibly long after the user gave up and left the screen. Repeated taps queue repeats. The "Are you online?" toast in shareInvite.ts:14 never fires offline. An app kill drops them (not persisted).
- Confidence: high
- Fix idea: give non-queued mutations networkMode "always" so they fail at once with "Can't reach the server".

### [medium] One stale mutation error masks every later error
- Where: G:40, rendered at G:128
- Trigger: Add member fails (e.g. already a member). Then remove a member who has a balance. `add.error ?? remove.error ?? ...` still picks the add error.
- Impact: wrong message, and the balance refusal (also for Leave and Delete) never appears. Old errors stay after unrelated successes. Errors from rename, type or currency at the top of the screen render far below, likely off view.
- Confidence: high
- Fix idea: toast each error from its own call, or reset the other mutations before starting one.

### [medium] Deleted group still offers writes the server always refuses
- Where: G:62 (name), 67-68 (type), 71-72 (currency), 94 (remove), 107 (friend chips), 114-116 (add by email), 132 (leave)
- Trigger: open settings of a deleted group (the route to Restore) and use any of these.
- Impact: 404 "not found" (groupsService.ts:57, membersService.ts:22 and 51). docs/server/features/Groups.md says this page offers only Restore.
- Confidence: high
- Fix idea: gate these on `!group.deletedAt`.

### [low] No pending guard on add-friend chips, member remove, Leave, Delete, Restore
- Where: G:94-96, 107-108, 132-140
- Trigger: double-tap a friend chip on a slow network. The buttons also stay live while the success handler waits for five query families to refetch (mutations.ts:64, 134-135).
- Impact: the second add returns 409 and shows "Already a member" for a successful add. Restore has no spinner or toast.
- Confidence: high
- Fix idea: disable while the matching mutation `isPending`.

### [low] Undo after deleting a group fails silently
- Where: G:140
- Trigger: delete, then tap Undo and the restore request fails (server error, rate limit, or offline). The screen is dismissed, so `restore.error` is never rendered and useRestoreGroup has no onError (mutations.ts:134, 157).
- Impact: the toast disappears and the group stays deleted with no message.
- Confidence: high
- Fix idea: `restore.mutateAsync(id).catch(() => toast("Couldn't restore the group"))`.

### [low] A rename finishing late discards newer typing
- Where: G:46-49
- Trigger: tap Save, keep typing before the response and refetch finish. `onSuccess` calls `setTitle(null)`.
- Impact: the unsaved newer text is replaced by the previously sent name.
- Confidence: high
- Fix idea: `setTitle((cur) => (cur?.trim() === t ? null : cur))`.

### [low] Name fields have no maxLength
- Where: G:62, G:115 (also NewGroupScreen.tsx:35)
- Trigger: paste more than 100 characters. The limit is 100 (packages/validator/src/common.ts, `Name`).
- Impact: the save is rejected only after submit. Backlog A-10 says input max lengths were added.
- Confidence: high
- Fix idea: `maxLength={100}`.

### [low] Simplify debts switch has no accessible name
- Where: apps/mobile/src/features/groups/GroupBalances.tsx:23
- Trigger: focus the switch with TalkBack.
- Impact: announced as a bare on/off switch.
- Confidence: high
- Fix idea: `accessibilityLabel="Simplify debts"`.

### [low] Invite link failures always blame the connection
- Where: apps/mobile/src/features/groups/shareInvite.ts:14
- Trigger: share or reset returns 429 (WRITE_LIMIT) or 404 (group deleted meanwhile).
- Impact: "Couldn't get the invite link. Are you online?" while online; the real reason is hidden.
- Confidence: high
- Fix idea: toast `errorMessage(error)`.

### [low] Currency search text survives closing the sheet
- Where: apps/mobile/src/features/expenses/PickerSheets.tsx (CurrencySheet `q`)
- Trigger: type a search, close by tapping outside, reopen.
- Impact: the list opens still filtered, possibly empty.
- Confidence: high
- Fix idea: clear `q` in the sheet's `onClose`.
