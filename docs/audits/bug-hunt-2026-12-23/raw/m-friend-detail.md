# m-friend-detail: Mobile route apps/mobile/src/app/friends/[id].tsx and every screen/component/hook it uses

Paths are relative to /Users/manaskushwaha/Desktop/projects/Splitwise. All traced in code; not reproduced on a device. Server-side findings already in api-friends-userId.md (unsettleable pairwise debts, uppercase id, concurrent remove) are not repeated.

### [high] A rejected payment, expense, edit or delete can never be dismissed, and its reason is never shown
- Where: apps/mobile/src/ui/SyncStatus.tsx:49-51, apps/mobile/src/features/expenses/ExpenseRow.tsx:20,28,48, apps/mobile/src/features/settle/SettleScreen.tsx:51,99, packages/api-client/src/react/offline.ts:78,213-226
- Trigger: record a payment offline (or while another device settles the same debt). The replay returns 422 OVERPAYMENT. Any other permanent 4xx on a queued create/edit/delete does the same.
- Impact: the user was already toasted "Payment recorded" or "saved offline". The row then reads "Couldn't save · tap to retry" forever: retry fails again, swipe is disabled for pending rows, `PendingWrites` filters to comments so there is no Dismiss button, the mutation is persisted with gcTime Infinity, and `p.failed` (the server message) is never rendered. `settle-error` is dead code because `fire` uses a separate observer and the screen has closed. Only signing out clears it. Web `PendingWrites.tsx:43-47` has the same comment-only filter.
- Confidence: high
- Fix idea: on a failed row, show the message and offer Retry or Discard (`dismissWrite`).

### [medium] Opposite debts in two groups show "All settled up", disable Settle up, and allow removing the friend
- Where: apps/web/src/server/features/Friends/friendsService.ts:78,85; packages/core/src/balances.ts:35-55; apps/mobile/src/features/friends/FriendDetailScreen.tsx:47,61,64
- Trigger: friend owes me 10 USD in group A and I owe them 10 USD in group B (or group versus non-group).
- Impact: the total nets to zero, so the hero says "All settled up" while the group rows below show debts; Settle up is disabled although the settle screen would list both; DELETE succeeds. This contradicts docs/server/features/Friends.md:31 ("zero balance in every currency and every context").
- Confidence: high
- Fix idea: check zero per group in `removeFriend`, and enable Settle up when any `groups[].balances` is non-zero.

### [medium] A failed expenses request shows "No shared expenses yet."
- Where: apps/mobile/src/features/friends/FriendDetailScreen.tsx:97
- Trigger: the friend request succeeds, the first expenses page fails (5xx, timeout) with nothing cached. `ex.error` is never read.
- Impact: a friend with a balance appears to have no expenses, with no error or retry. A failed next page (line 96) is also silent.
- Confidence: high
- Fix idea: render `ErrorState` with `ex.refetch` when `ex.error` and there are no items.

### [medium] A failed refetch replaces the loaded friend screen with a full error page
- Where: FriendDetailScreen.tsx:38-44
- Trigger: data is loaded, then a pull-to-refresh or background refetch fails (5xx or unreachable server while the device reports online). React Query keeps `data` and sets `error`.
- Impact: cached balance, groups and expenses disappear behind ErrorState.
- Confidence: high
- Fix idea: branch on `!f.data` instead of `f.error`.

### [medium] Offline: never-loaded friend spins forever with no message, and pull-to-refresh never stops
- Where: FriendDetailScreen.tsx:38-42,79; apps/mobile/src/ui/usePullRefresh.ts:7-10; packages/api-client/src/react/offline.ts:29-30
- Trigger: offline, open a friend with no cache; or pull to refresh a cached one. With `offlineFirst` and retry 1, the first attempt fails and the retry pauses until reconnect.
- Impact: endless skeleton (`OfflineBanner` exists only in the loaded branch), or a refresh spinner that runs until the network returns because the refetch promise does not settle.
- Confidence: high for the skeleton, medium for the spinner (not run on a device)
- Fix idea: show the banner in the pending branch; in usePullRefresh do not await when `onlineManager.isOnline()` is false.

### [medium] Add expense on a non-friend co-member's page opens the form without that person
- Where: FriendDetailScreen.tsx:66-67; apps/mobile/src/features/expenses/usePeople.ts:17; server gate friendsService.ts:55 (`canSeeUser`)
- Trigger: open the page of someone you share a group with but are not friends with, tap Add expense.
- Impact: they are silently dropped from the people list, so the expense cannot include them. Remove friend on the same page answers 404. There is no "Add as friend". (Mobile side of the co-member finding in api-friends-userId.md.)
- Confidence: high
- Fix idea: return `isFriend` in FriendDetail and offer "Add as friend" instead of Add expense and Remove.

### [low] Settle up says "You're all settled up" when loading the friend failed
- Where: apps/mobile/src/features/settle/SettleScreen.tsx:33,38,74
- Trigger: open /settle?friendId=X (or groupId) with no cached data and the request fails. `friend.error` and `group.error` are never read.
- Impact: a false "Nothing to settle" instead of an error. Unlikely from the friend screen, where the data is already cached.
- Confidence: high
- Fix idea: render `ErrorState` when the query has an error and no data.

### [low] Remove friend while offline gives no feedback
- Where: FriendDetailScreen.tsx:32; packages/api-client/src/react/mutations.ts:50 (default networkMode "online")
- Trigger: offline, confirm Remove.
- Impact: the mutation pauses silently (no toast, spinner or error), can be queued repeatedly, and may fire later or be lost when the app closes.
- Confidence: high
- Fix idea: networkMode "always" for non-queued mutations.

### [low] Remove-friend error can be off screen
- Where: FriendDetailScreen.tsx:69 (inside the list header) versus the fixed button at :30
- Trigger: scroll down, tap Remove friend while a balance exists (409 BALANCE_NOT_ZERO).
- Impact: the action appears to do nothing.
- Confidence: high
- Fix idea: toast the error.

### [low] Successful removal can flash "Not found" before navigating back
- Where: packages/api-client/src/react/mutations.ts:40,50,109-111; FriendDetailScreen.tsx:32,38-42
- Trigger: remove a friend with whom you share no group or expense.
- Impact: `friendsChanged` invalidates and awaits the active `['friends', id]` query, which now 404s, so the error page renders before the toast and router.back().
- Confidence: medium
- Fix idea: `removeQueries` for that friend key, or invalidate only the list.

No dark-mode colour defects found: the route and its components use theme tokens (avatars are deliberately light pastels in both modes).
