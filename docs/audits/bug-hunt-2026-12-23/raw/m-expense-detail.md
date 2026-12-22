# m-expense-detail: Mobile route apps/mobile/src/app/expenses/[id]/index.tsx

Full pass done (replaces the earlier partial report). All traced by reading code; nothing was run on a device.
Paths are relative to the repo root; "Detail" = apps/mobile/src/features/expenses/ExpenseDetailScreen.tsx.

### [high] A second edit made while the first is still queued silently erases the first
- Where: Detail:22 (plain useExpense, no pending overlay); apps/mobile/src/features/expenses/ExpenseFormScreen.tsx:116 (update.fire); packages/api-client/src/react/offline.ts:66-71, 87-95 (rebaseEdits)
- Trigger: offline, edit an expense's amount and Save. The detail screen still shows the old values. Edit again (form is built from the old cache), change only the description, Save. Reconnect.
- Impact: edit 1 applies, rebaseEdits moves edit 2's baseUpdatedAt forward so no STALE_EDIT fires, and edit 2 (full replace, old amount) reverts edit 1. Money change is lost with no message. The same window exists online while the first save is slow. Offline delete is likewise not shown: reopening the expense shows it live with Delete.
- Confidence: high
- Fix idea: apply pending writes (applyPending) to the detail and edit screens so the second form starts from edit 1.

### [medium] "Added by Someone" when the creator is not part of the split
- Where: Detail:56 with features/expenses/expenseText.ts:5-6; apps/web/src/server/features/Expenses/expenseView.ts:35, 47 (users = share holders only)
- Trigger: in a group, A records an expense that B paid for B and C; B or C opens it.
- Impact: the creator shows as "Someone", so nobody can see who added it.
- Confidence: high
- Fix idea: include createdBy in `users` in loadExpenses (or look the name up in the group's members).

### [medium] Payment detail says the recipient "owes"
- Where: Detail:65
- Trigger: open any settle-up payment from Alice to Bob.
- Impact: it reads "Paid by Alice" / "Owed by Bob ₹500", implying Bob still owes. Web says "Paid to" (apps/web/src/components/ExpenseDrawer.tsx:109).
- Confidence: high
- Fix idea: label "Paid to" when e.isPayment.

### [medium] Full action set shown where every action fails "Not found"
- Where: Detail:36 (`live = !e.deletedAt` is the only gate), 43-50, 76-86; apps/web/src/server/features/Expenses/expenseWrite.ts:52-59
- Trigger: open an expense of a group you were removed from or left (you still have a share, so it is readable), or of a deleted group.
- Impact: Edit, Delete, Add receipt, Restore and the comment box are all offered; each fails with a "Not found" error (Edit lets you fill the whole form first).
- Confidence: high
- Fix idea: check the group (membership, deletedAt) and render read-only.

### [medium] Failed "Undo" after delete is silent
- Where: Detail:39 (toast Undo calls `restore.mutate(id)`, then `router.back()`); packages/api-client/src/react/mutations.ts:105-113
- Trigger: delete, screen pops, tap Undo, restore is rejected (422, 429, 5xx) or the connection has dropped.
- Impact: the only error display was on the unmounted screen and there is no global mutation error toast (watchConflicts covers STALE_EDIT only). The expense stays deleted with no message; offline, the restore is only paused in memory (not in QUEUED) and is lost if the app is closed.
- Confidence: high
- Fix idea: `restore.mutateAsync(id).catch(toast)` in the Undo handler.

### [medium] Receipt is cropped and cannot be opened full size
- Where: apps/mobile/src/features/expenses/ReceiptImage.tsx:5; features/shared/AuthImage.tsx:13 (`contentFit="cover"`, height 240)
- Trigger: attach a portrait receipt photo and open the expense.
- Impact: top and bottom (often total and items) are cut off, with no tap-to-view or zoom. A failed image load also leaves a blank box.
- Confidence: high
- Fix idea: contentFit="contain" and a tap that opens a full-screen view.

### [medium] Failed comments load shows "No comments yet."
- Where: features/expenses/Comments.tsx:15, 20
- Trigger: the comments request fails with nothing cached (5xx, timeout, 429) while the expense loaded.
- Impact: user is told there are no comments; q.error is never read, no retry.
- Confidence: high
- Fix idea: show errorMessage(q.error) with retry when `q.error && !q.data`.

### [low] Offline: receipt upload/remove, restore and comment delete hang or do nothing
- Where: Detail:80, 82, 85; Comments.tsx:22; offline.ts:29 (offlineFirst set for queries only), 34 (these four not in QUEUED)
- Trigger: airplane mode, then any of these.
- Impact: React Query pauses the mutation: upload and restore spin until reconnect, remove receipt and delete comment show nothing at all, and all are dropped if the app is killed. The composer guards exactly this case; these do not.
- Confidence: high
- Fix idea: same onlineManager.isOnline() check and toast as CommentComposer.send.

### [low] Deleted comment text stays in the Activity feed
- Where: packages/api-client/src/react/mutations.ts:93 (invalidates only ['expenses'])
- Trigger: delete your comment, open the Activity tab.
- Impact: the server scrubbed the text, but the cached feed (staleTime Infinity; a comment delete logs no activity, so no ping) still shows the excerpt until the app is backgrounded or reconnects.
- Confidence: high
- Fix idea: also invalidate keys.activity().

### [low] Delete gives no in-progress state and can be fired twice
- Where: Detail:39, 47
- Trigger: slow network, confirm Delete, nothing changes, tap trash and confirm again.
- Impact: two DELETEs (server ignores the second), two toasts, both success callbacks run; if the server is unreachable the screen gives no feedback for minutes while the write retries.
- Confidence: medium
- Fix idea: disable the trash button while del.isPending and show a spinner.

### [low] Failed comment can be posted twice
- Where: Comments.tsx:53-56; offline.ts:128, 213-220
- Trigger: a send ends in failure after the server saved it (lost responses until retries run out); the text is still in the box, so you press Send again (new id), or also tap retry on the failed pending row.
- Impact: duplicate comment, and the old "Couldn't save" entry stays in the pending list after a successful resend.
- Confidence: medium
- Fix idea: reuse the failed comment's id while the text is unchanged.

### [low] Comment typed while the previous one is sending is erased
- Where: Comments.tsx:55 (`onSuccess: () => setText("")`)
- Trigger: slow network, press Send, keep typing (input stays editable); the first request succeeds.
- Impact: the new draft is wiped.
- Confidence: high
- Fix idea: clear only if the text still equals what was sent.

### [low] Stale action error stays up and hides newer errors
- Where: Detail:33, 87
- Trigger: a receipt upload fails (too large, rate limit), then "Remove receipt" succeeds or itself fails.
- Impact: the old upload message remains after the success; the newer remove error is never shown.
- Confidence: high
- Fix idea: reset() the other mutations before starting one.

### [low] Cached expense stays on screen after a 404
- Where: Detail:29-30
- Trigger: the expense stops being visible to you (404 on refetch) while cached, including via the 7-day persisted cache.
- Impact: old details and all buttons remain with no notice. The cached-wins rule is meant for offline but applies to every error.
- Confidence: medium
- Fix idea: show ErrorState for ApiError 403/404 even when data is cached.

## Checked, no finding
- Keyboard: Screen uses KeyboardAvoidingView with the composer in the footer and keyboardShouldPersistTaps="handled".
- Dark mode: all colours on this screen and Comments come from useColors/usePastels; Avatar uses fixed dark text on light pastels by design.
- Dates (date-only strings parsed as local), receipt picker and camera permission path, comment-delete authorization, restore/delete server locking.
