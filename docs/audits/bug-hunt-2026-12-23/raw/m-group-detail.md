# m-group-detail: Mobile group detail route (apps/mobile/src/app/groups/[id]/index.tsx)

Paths are relative to the repo root; `M/` = apps/mobile/src, `AC/` = packages/api-client/src/react.

### [high] A rejected expense, edit, delete or payment stays in the list for good and cannot be dismissed
- Where: M/ui/SyncStatus.tsx:50; M/features/expenses/ExpenseRow.tsx:20,48; AC/pending.ts:64,86-89; AC/offline.ts:78,213-226
- Trigger: add or edit offline (or with the instant `fire` path, M/features/expenses/ExpenseFormScreen.tsx:115-117), then the server says no (member left -> 422, group deleted -> 404, someone else edited -> 409 STALE_EDIT).
- Impact: the mutation is kept and persisted (`gcTime: Infinity`). Mobile offers Dismiss only for comments, and the row's only tap action is retry, which fails again. A rejected add stays as a phantom row; a rejected edit keeps overwriting the server's row with my rejected values, and that expense can no longer be opened from the list; a rejected delete shows the expense as deleted. Only sign-out clears it. An online save with a receipt that errors leaves the same ghost, so fixing the form and saving again gives a real row plus the phantom. docs/architecture/offline-and-sync.md:43 says dismissing lives in the "Waiting to sync" box, which never lists these.
- Confidence: high
- Fix idea: give failed rows in ExpenseRow a retry/discard choice calling `dismissWrite(qc, p.pendingKey)`.

### [medium] "You are settled up" shown above real debts, and Settle up is hidden
- Where: M/features/groups/GroupDetailScreen.tsx:50-51,107; packages/core/src/balances.ts:58-59
- Trigger: simplify debts off; in one currency A owes me 10 and I owe B 10. My net is 0 but `simplifiedDebts` (= pairwise debts) has two rows of mine.
- Impact: header says settled while listing "You owe B" and "A owes you"; no Settle up button.
- Confidence: high
- Fix idea: base the text and the button on `mine.length || myDebts.length`.

### [medium] Removed from a group (or other 403/404 on refetch): the stale group stays fully usable
- Where: M/features/groups/GroupDetailScreen.tsx:79,99,106; AC/sync.ts:17
- Trigger: another member removes me while I have the group cached; the live-sync refetch of group and expenses returns 404.
- Impact: React Query keeps the old data and `g.error` is read only when there is no data, so balances, expenses, share button and FABs remain; actions fail later (adds become the stuck rows above).
- Confidence: high
- Fix idea: show the error state when `g.error` is a 404.

### [medium] Opening a never-viewed group while offline shows a skeleton forever
- Where: M/features/groups/GroupDetailScreen.tsx:79-83; AC/offline.ts:29-30
- Trigger: offline, tap a group in the (cached) list whose detail was never fetched.
- Impact: `offlineFirst` tries once, then pauses the retry; status stays pending with no error, so `<Loading />` stays. The offline banner is only in the loaded header, and there is no retry or explanation.
- Confidence: high
- Fix idea: when `g.fetchStatus === "paused"` and there is no data, show the offline banner / error state.

### [medium] A failed background refetch removes the group and its expenses from the offline cache
- Where: AC/offline.ts:252 (`shouldDehydrateQuery: status === "success"`)
- Trigger: cached group; phone "connected" but server unreachable (or 5xx); the start/focus/live-sync refetch fails, so the query's status becomes `error` although it still holds data. The persister then writes the cache without it. Kill the app and reopen offline.
- Impact: previously saved group data is gone; offline view shows nothing (see previous finding).
- Confidence: medium (traced through React Query v5 status semantics, not run on a device)
- Fix idea: persist queries with `q.state.data !== undefined`.

### [low] A failed next page is silent
- Where: M/features/groups/GroupDetailScreen.tsx:98,103
- Trigger: the request for page 2 fails.
- Impact: `isFetchNextPageError` blocks further fetches and the footer is only a spacer, so older expenses look nonexistent until a pull-to-refresh.
- Confidence: high
- Fix idea: render a retry row in the footer when `ex.isFetchNextPageError`.

### [low] Swipe-to-delete is offered in a deleted (read-only) group
- Where: M/features/expenses/ExpenseRow.tsx:28; apps/web/src/server/features/Expenses/expenseWrite.ts:58
- Trigger: open a deleted group (its expenses have no `deletedAt` of their own), swipe a row, tap the bin.
- Impact: server answers 404 ("Not found"); offline it queues a delete that becomes a stuck failed row.
- Confidence: high
- Fix idea: pass `readOnly={!!group.deletedAt}` to ExpenseRow.

### [low] Non-queued actions offline pause silently (Undo, simplify switch, share invite)
- Where: M/features/expenses/ExpenseRow.tsx:24; M/features/groups/GroupBalances.tsx:23-27; M/features/groups/shareInvite.ts:9-14
- Trigger: offline, flip "Simplify debts" or tap Share; or tap Undo after a delete once the connection has dropped. These mutations use React Query's default `networkMode: "online"`.
- Impact: no error and no feedback: the switch stays disabled, the "Are you online?" toast never fires (the share sheet can pop up later), and the unpersisted write is lost if the app is killed. Undo also has no `onError`, so a server rejection (e.g. 422) is silent too.
- Confidence: high
- Fix idea: toast when offline before mutating; add `onError` to the Undo restore.

### [low] Pull-to-refresh spins until the connection returns
- Where: M/ui/usePullRefresh.ts:9
- Trigger: pull down on the group while offline.
- Impact: the refetch promises stay pending while the retry is paused, so the spinner never stops.
- Confidence: medium
- Fix idea: stop the spinner immediately when `!onlineManager.isOnline()`.

### [low] Pending rows name non-friend group members "Someone"
- Where: AC/pending.ts:62,69
- Trigger: offline add in a group where the payer is a member but not my friend.
- Impact: the row reads "Someone paid ..." until synced.
- Confidence: high
- Fix idea: also pass the cached group members as `users`.

Checked, nothing found: money math (bigint throughout; FX only for the ≈ totals line), group totals SQL, listExpenses authorization/cursor, groupDetail access, month grouping, dark-mode colours, delete toast callbacks.
