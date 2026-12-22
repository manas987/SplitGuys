# m-expenses-list: Mobile all-expenses route (apps/mobile/src/app/expenses/index.tsx)

### [high] A rejected delete/edit/add/payment can never be dismissed; the row is stuck for good
- Where: apps/mobile/src/ui/SyncStatus.tsx:50; apps/mobile/src/features/expenses/ExpenseRow.tsx:20; packages/api-client/src/react/offline.ts:78, 214-226
- Trigger: In All expenses, swipe-delete an expense of a group you have left (server 404, expenseWrite.ts:58), or one the server refuses with 422 "would change the balance of someone who has left" (lifecycle.ts:22).
- Impact: The failed mutation is kept (gcTime Infinity, persisted across restarts). The only Dismiss button is in PendingWrites, which filters to comments only. The row can only "tap to retry" (same 4xx every time), cannot be opened or swiped. Only sign-out clears it. For a payment you are not part of, even the "Couldn't save" text is hidden (ExpenseRow.tsx:36).
- Confidence: high
- Fix idea: give failed rows a Retry / Discard action sheet (dismissWrite already exists).

### [medium] A rejected delete still shows the expense as deleted
- Where: packages/api-client/src/react/pending.ts:64, 82-85
- Trigger: any delete that the server rejects (cases above).
- Impact: applyPending sets deletedAt for failed deletes too, so a live expense that still counts in balances is shown dimmed as "deleted".
- Confidence: high
- Fix idea: set deletedAt only while the delete is pending; a failed one keeps the saved row plus the failure mark.

### [medium] A stale-edit failure shows my rejected values and retries the same 409 forever
- Where: packages/api-client/src/react/pending.ts:86-89; offline.ts:75, 214-220; ExpenseRow.tsx:20
- Trigger: edit offline, someone else edits the same expense, reconnect (409 STALE_EDIT).
- Impact: The list is refetched, but the failed edit is overlaid on top, so the other person's version is hidden. Tapping resends the old baseUpdatedAt (409 again) instead of opening the expense, despite the "reopen it" message. Cannot be dismissed (first finding).
- Confidence: high
- Fix idea: on STALE_EDIT remove the mutation (the toast already explains it).

### [medium] Offline with nothing cached, All expenses shows the loading skeleton forever
- Where: apps/mobile/src/features/expenses/AllExpensesScreen.tsx:23, 29
- Trigger: open All expenses offline before it was ever loaded (or after the cache expired), with an empty search.
- Impact: query is pending + paused, but `offline` requires a search term, so skeletons never end; no offline message, and expenses added offline are not shown.
- Confidence: high
- Fix idea: drop `!!q &&` from `offline` and word the text for both cases.

### [medium] While searching, pending and failed edits/deletes are not shown
- Where: apps/mobile/src/features/expenses/AllExpensesScreen.tsx:22
- Trigger: search, then swipe-delete a result while offline; toast says "Delete saved offline".
- Impact: the row stays unchanged and swipeable with old values (also for offline edits), so it looks like nothing happened; a failed one gives no retry.
- Confidence: high
- Fix idea: apply pending edits/deletes to search results and only exclude pending adds.

### [low] First tap on a search result only closes the keyboard
- Where: apps/mobile/src/features/expenses/AllExpensesScreen.tsx:30-44
- Trigger: type a search, keyboard still open, tap a row (or swipe Delete).
- Impact: SectionList has no keyboardShouldPersistTaps (default "never") and Screen scroll={false} adds no ScrollView, so the tap is swallowed.
- Confidence: high
- Fix idea: add keyboardShouldPersistTaps="handled".

### [low] A failed next page is silent; the list looks complete
- Where: apps/mobile/src/features/expenses/AllExpensesScreen.tsx:29, 41, 45
- Trigger: scroll to the end while page 2 fails (server error or connection lost).
- Impact: ex.error is ignored once data exists and the footer is blank, so older expenses seem not to exist; no retry button.
- Confidence: medium
- Fix idea: show "Couldn't load more - retry" in ListFooterComponent when isFetchNextPageError.

### [low] Scrolling to the end can cancel a live-sync refetch and lose that update
- Where: apps/mobile/src/features/expenses/AllExpensesScreen.tsx:41
- Trigger: a ping invalidates the list and, while it is refetching, onEndReached calls fetchNextPage (only isFetchingNextPage is checked).
- Impact: TanStack's default cancelRefetch cancels the refresh, appends the next page to the old data and clears the invalidated flag; with staleTime Infinity the change stays hidden until another refresh.
- Confidence: medium
- Fix idea: guard with !ex.isFetching.

### [low] Pull-to-refresh spinner ignores the theme on Android
- Where: apps/mobile/src/features/expenses/AllExpensesScreen.tsx:37
- Trigger: dark mode, pull to refresh.
- Impact: only tintColor (iOS) is set, so Android draws the default white disc; Screen.tsx sets colors and progressBackgroundColor.
- Confidence: high
- Fix idea: pass colors={[c.text]} progressBackgroundColor={c.surface}.
