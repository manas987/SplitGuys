# x-offline-queue: packages/api-client/src/react offline queue, persistence, pending, mutations

### [high] A rejected add, edit, delete or payment can never be dismissed
- Where: apps/web/src/components/PendingWrites.tsx:39, apps/mobile/src/ui/SyncStatus.tsx:50; ExpenseList.tsx:57, apps/mobile/src/features/expenses/ExpenseRow.tsx:20; packages/api-client/src/react/offline.ts:78
- Trigger: any final error on a queued write: stale edit (409), delete or payment refused (422), expense gone (404). The dismiss box lists only `kind === "comment"`; a failed row's only action is retry.
- Impact: permanent persisted "Couldn't save" row. A failed edit keeps showing the rejected values over the server row, a failed delete keeps showing it as deleted, and the real expense cannot be opened from the list. Retrying a stale edit resends the same baseUpdatedAt, so it 409s forever. Only sign-out clears it. After a failed receipt-path save plus a corrected re-save (new draft id), tapping the leftover row can add a second expense.
- Confidence: high
- Fix idea: give failed rows a "Discard" action (dismissWrite) next to retry, and list all failed writes in the box.

### [high] A failed refetch removes that query from persisted storage
- Where: packages/api-client/src/react/offline.ts:252 (with offline.ts:30)
- Trigger: the device reports online but the API is unreachable or returns 500 (bad Wi-Fi, outage). onRestored invalidates everything, the refetches fail after one retry, status becomes "error", and the next save dehydrates only "success" queries.
- Impact: cached data still in memory is deleted from disk; restarting the app, now or fully offline, shows nothing. Defeats the offline-first cache.
- Confidence: high
- Fix idea: dehydrate any query with `state.data !== undefined`.

### [high] Same user loses all queued writes when signing back in after an expired session
- Where: packages/api-client/src/react/mutations.ts:22-25 (with offline.ts:242-246 and 252)
- Trigger: `prev` comes only from the cached `me` query. (a) App unused over a week with an expired session: restoreClient drops queries, `me` 401s with no data. (b) `me` 401s (status error, so not persisted), then the page reloads (web toLogin) or the mobile app restarts before sign-in. In both, `prev` is undefined and `qc.clear()` runs.
- Impact: offline expenses and payments are silently destroyed, against the documented guarantee (B-04).
- Confidence: high for (a), medium for (b)
- Fix idea: persist the queue owner's user id separately (or in the mutation variables/meta) and compare against that.

### [medium] Sign-out does not cancel a write that is retrying; it can be sent as the next user
- Where: packages/api-client/src/react/mutations.ts:25,45; apps/mobile/src/state/AuthProvider.tsx:34; offline.ts:81
- Trigger: user A adds an expense while the server is unreachable (NetworkError backoff, several minutes), signs out, user B signs in. `qc.clear()` does not stop a running retryer (checked with a small bun test: the mutationFn ran again after clear()). The next attempt uses B's token or cookie.
- Impact: A's write, which the dialog said "will be lost", is recorded as B's if B is eligible (shared phone, group members), or sent after A signs back in.
- Confidence: high
- Fix idea: record the owner id per queued write and have `retry`/mutationFn abort when the current user differs or the mutation left the cache.

### [medium] Web: two tabs overwrite each other's queue and can replay it under another account
- Where: apps/web/src/app/providers.tsx:18; packages/api-client/src/react/offline.ts:237
- Trigger: (a) tab A queues a write offline; idle tab B has any cache event and saves its own cache to the same localStorage key; A is closed. (b) Tab A holds paused writes; in tab B the user signs out and another signs in; A reconnects. (c) Tab B re-saves the old account's cache after A signed out.
- Impact: (a) queued money writes lost; (b) sent with the other account's cookie; (c) previous user's data back on disk.
- Confidence: medium
- Fix idea: on the `storage` event / user change, reload other tabs; merge or lock the persisted queue.

### [medium] Web account deletion can leave the deleted user's cache in localStorage
- Where: apps/web/src/views/DeleteAccountDialog.tsx:45; packages/api-client/src/react/mutations.ts:47; offline.ts:234-237
- Trigger: web never calls removeItem(CACHE_KEY); it relies on the persister saving the cleared cache, which is throttled by 1 s, while leaveTo() unloads the page.
- Impact: name, email, expenses and friends stay on a shared computer. Plain sign-out also relies on the delayed write (only lost if the tab closes within 1 s).
- Confidence: medium
- Fix idea: `localStorage.removeItem(CACHE_KEY)` in the logout and delete success paths, as mobile does.

### [medium] Any failure reading the stored cache deletes the queued writes
- Where: packages/api-client/src/react/offline.ts:237-249
- Trigger: cache and queue share one storage value. On Android, AsyncStorage cannot read a row over about 2 MB (CursorWindow); a heavy account (all spending rows plus expense pages) can write it but not read it. persistQueryClientRestore then calls removeClient().
- Impact: unsynced expenses and payments are lost along with the cache.
- Confidence: low
- Fix idea: store the mutation queue under its own key, apart from cached reads.

### [low] Web: a connection drop while reading the response body is a permanent failure, and a stalled body has no timeout
- Where: packages/api-client/src/client.ts:84,94
- Trigger: headers arrive, then the body fails or stalls. The timer is already cleared; `res.text()` throws a raw TypeError (not NetworkError) or never settles.
- Impact: a queued write (maybe already committed) is marked failed and not retried, or the serial queue hangs until reload.
- Confidence: medium
- Fix idea: read the body inside the try/timeout and map errors to NetworkError.

### [low] Web: sign out while offline does nothing, then signs out later on its own
- Where: apps/web/src/views/AccountView.tsx:56; mutations.ts:45
- Trigger: offline, press Sign out. The logout mutation uses networkMode "online", so it pauses; onError never fires.
- Impact: disabled button with no message; the sign-out (and queue wipe) happens at whatever time the connection returns.
- Confidence: high
- Fix idea: networkMode "always" for logout, so the existing error toast shows.

### [low] Web: a failed list refetch hides cached expenses and pending rows behind an error
- Where: apps/web/src/components/ExpenseList.tsx:47
- Trigger: cached list, reported online, API unreachable; the refetch errors and `q.error` is checked before the data.
- Impact: saved and unsynced rows disappear from view (mobile shows cached data over errors).
- Confidence: high
- Fix idea: show ErrorState only when there is no data.

### [low] Mobile blocks offline comments although comments are queued
- Where: apps/mobile/src/features/expenses/Comments.tsx:54-55
- Trigger: offline, press Send on a comment.
- Impact: toast "Comments need a connection"; web queues it and the offline doc lists createComment as queued. The code comment is stale.
- Confidence: high
- Fix idea: drop the online check and clear the text on the null result.
