# web-friend-detail: Web friend detail page (/friends/[id]) and everything it renders

Checked against the current working tree (includes uncommitted changes). Paths under apps/web/src unless they start with packages/.

### [high] A group member who left can stay "owing" on the friend page, with no way to settle
- Where: server/features/Groups/membersService.ts:63-64 (leaving checks group nets only); server/features/Friends/friendsService.ts:58-61,78 (friend view is pairwise), :85-86 (removal blocked on pairwise); server/features/Expenses/expenseWrite.ts:72-78 via Payments/paymentsService.ts:38
- Trigger: Group of A, B, C. A pays 10 for B only; B pays 10 for C only. B's net is 0, so B leaves. A opens /friends/B, sees "you are owed 10" for that group, then Settle up and Record payment.
- Impact: The payment is refused ("Everyone in the expense must be a group member"). "Remove friend" is refused with BALANCE_NOT_ZERO. Both stay that way unless B rejoins. If the viewer is the one who left, the group row (views/FriendView.tsx:109) links to a 404. A simplified group reaches the same state after its suggested payments are made.
- Confidence: high
- Fix idea: Block leaving while any pairwise balance in the group is non-zero, or have the friend view drop debts the group considers cleared.

### [high] Non-friends and deleted accounts get the full friend page; "Add as friend" is unreachable
- Where: views/FriendView.tsx:55 (NotAFriend only on NOT_FOUND), :74-88 (actions); server/features/Friends/friendsService.ts:55 (canSeeUser, so co-members get 200); components/ExpenseComposer.tsx:52-53 with components/AddExpenseModal.tsx:89-90
- Trigger: Open /friends/<id> of someone you only share a group or expense with, or of a deleted account you have history with.
- Impact: No "Add as friend" button. "Remove friend" is offered and fails (404). "Add expense" shows a composer listing only you, while the form still includes the other person (the preview shows your half). Save says "Added", then the row fails with "Everyone in the expense must be your friend". Breaks ui-audit-web item 56.
- Confidence: high
- Fix idea: Return isFriend from getFriend and choose the header actions from it and from status "deleted".

### [high] A rejected add, edit, delete or payment can never be dismissed
- Where: components/PendingWrites.tsx:39 (lists only kind "comment"; the only web caller of dismissWrite); components/ExpenseList.tsx:57 (a failed row's only action is retry)
- Trigger: Any permanent rejection, e.g. an edit that returns 409 STALE_EDIT, an OVERPAYMENT from Settle up, or the 422 above.
- Impact: The row stays and is persisted across reloads (packages/api-client/src/react/offline.ts:253-254). Tapping retries and fails again. A failed edit keeps showing your rejected values over the saved version and the expense cannot be opened; a failed delete keeps showing it as deleted. docs/architecture/offline-and-sync.md:43 says dismissing lives in the "Waiting to sync" box, but these rows are not listed there.
- Confidence: high
- Fix idea: Add a Dismiss control to failed rows that calls dismissWrite.

### [medium] A failed next page or background refetch replaces loaded content with an error screen
- Where: components/ExpenseList.tsx:47; views/FriendView.tsx:56
- Trigger: Scroll a long shared list and let page 2 fail; or a focus refetch fails while data is cached.
- Impact: React Query sets `error` while keeping `data`, so the whole list (or page) becomes "Something went wrong". The "Couldn't load more · Retry" button (ExpenseList.tsx:63) is never rendered, although backlog A-09 records load-more handling as fixed.
- Confidence: high
- Fix idea: Show ErrorState only when there is no data.

### [medium] A refused Restore (including Undo after delete) fails silently
- Where: components/ExpenseDrawer.tsx:90 and :101 (restore.mutate with no onError; `restore.error` is never rendered)
- Trigger: Open a deleted shared expense from the friend page after that friendship or group membership ended, and tap Restore; or tap Undo when the restore request fails.
- Impact: The server answers 422 (or the request fails) and nothing is shown; the user may think it was restored.
- Confidence: high
- Fix idea: Pass onError that toasts the message.

### [low] Offline with nothing cached shows a skeleton forever
- Where: views/FriendView.tsx:57; components/ExpenseList.tsx:46
- Trigger: Offline, open a friend never loaded before.
- Impact: The query is pending and paused; no offline message (only search has one, ExpenseList.tsx:45).
- Confidence: medium
- Fix idea: Treat isPending with fetchStatus "paused" as an offline empty state.

### [low] Pending expenses that do not involve you appear under "Shared expenses"
- Where: packages/api-client/src/react/pending.ts:94
- Trigger: Add a group expense that includes the friend but not you, then view their page before it syncs.
- Impact: It is listed as shared, then vanishes once saved (the server requires both of you to have a share).
- Confidence: high
- Fix idea: When filtering by friend, require my share too.

### [low] Removing a friend with nothing shared can flash "Page not found"
- Where: views/FriendView.tsx:55 and :62
- Trigger: Remove a friend with no shared group or expense.
- Impact: Invalidation refetches the friend (404) before onSuccess navigates, so the 404 view can render briefly.
- Confidence: medium
- Fix idea: Skip the NotAFriend branch while the removal is pending or has succeeded.
