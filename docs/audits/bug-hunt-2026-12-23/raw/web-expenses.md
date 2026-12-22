# web-expenses: web /expenses page (all expenses + search), ExpenseDrawer, AddExpenseModal edit flow

### [high] A rejected write can never be dismissed; the row is stuck and cannot be opened
- Where: apps/web/src/components/ExpenseList.tsx:57; apps/web/src/components/PendingWrites.tsx:39; packages/api-client/src/react/offline.ts:78 (gcTime Infinity), :214 (retryWrite), :223 (dismissWrite)
- Trigger: edit an expense that someone else changed meanwhile (409 STALE_EDIT), or delete one involving a person who left (422). The row's click is `retryWrite`, which re-sends the same variables (same baseUpdatedAt). `dismissWrite` is only wired to queued comments.
- Impact: "Couldn't save ... tap to retry" stays forever (error mutations are persisted to localStorage with gcTime Infinity). The row keeps showing the user's rejected values (or "Deleted") over the server's, the drawer cannot be opened for it, and every retry fails again. A rejected add is a phantom expense that cannot be removed.
- Confidence: high
- Fix idea: give failed rows a Discard action (dismissWrite) next to Retry, and drop STALE_EDIT mutations so the server row shows.

### [medium] Delete and Restore failures in the drawer are silent
- Where: apps/web/src/components/ExpenseDrawer.tsx:101 (`del.mutate` with only onSuccess), :90 and :101 (`restore.mutate`, no onError)
- Trigger: Delete or Restore that the server refuses (422 participant left group or unfriended; 404 for a removed member, who still sees these buttons on expenses they have a share in). Restore while offline (not a queued mutation). The same applies to the "Undo" toast.
- Impact: the spinner stops and nothing is said. A refused delete also leaves the list row struck through as "Deleted" though it was not deleted (see above). A failed restore leaves no trace at all.
- Confidence: high
- Fix idea: add onError that toasts `e.message` for both.

### [medium] While searching, unsaved and failed writes are invisible
- Where: apps/web/src/components/ExpenseList.tsx:44
- Trigger: with `?q=` active, edit or delete from the drawer and the server rejects it, or do it offline against cached results.
- Impact: the modal already toasted "Changes saved" (or "Delete saved offline"), but the row shows old values with no Saving/failed mark. A non-stale rejection is shown nowhere until the search is cleared.
- Confidence: high
- Fix idea: apply edits and deletes (not adds) to search results too.

### [medium] Editing a group expense that includes an ex-member: they are hidden but still in the split, and Save fails
- Where: apps/web/src/components/AddExpenseModal.tsx:90-92; apps/web/src/components/ExpenseComposer.tsx:49-50; packages/core/src/expenseForm.ts:255-260 (formFromExpense)
- Trigger: A, B, C split a group expense; C settles and leaves; A opens Edit and changes the name.
- Impact: only A and B are listed, but C stays in `included` (the equal preview divides by 3) or as an empty payer select. There is no way to see or untick C. Save closes the modal, toasts "Changes saved", then the server returns 422 and the row gets stuck (first finding). Mobile fixed the equivalent (backlog A-10); web did not.
- Confidence: high
- Fix idea: list the expense's ex-members in the form marked "left", and block Save with a reason while they are included.

### [medium] Offline, opening an expense that was never opened before shows a skeleton forever
- Where: apps/web/src/components/ExpenseDrawer.tsx:56-64; apps/web/src/components/AddExpenseModal.tsx:46 (`ready` needs `existing.data`)
- Trigger: go offline with the list cached and tap a row (or open `?edit=<id>`). `keys.expense(id)` is not seeded from the list; the fetch fails and its retry pauses, so there is neither data nor error.
- Impact: endless placeholder with no offline message, although the list already holds the full Expense object. Comments likewise render an empty section.
- Confidence: medium
- Fix idea: use the cached list row as initialData, or show "You're offline" when fetchStatus is paused.

### [low] After an offline delete the drawer still offers Edit and Delete
- Where: apps/web/src/components/ExpenseDrawer.tsx:54, :67, :87-104 (reads the query only, not pending writes)
- Trigger: offline, Delete, then Edit and Save in the same drawer.
- Impact: the expense looks undeleted. The queued edit replays after the delete, gets 404 and becomes a permanent failed row.
- Confidence: high
- Fix idea: treat a pending delete for this id as deleted in the drawer.

### [low] A deleted expense still offers receipt upload and comments, which the server refuses
- Where: apps/web/src/components/ExpenseDrawer.tsx:111-113 (ReceiptPanel, Comments not gated on `deleted`); apps/web/src/server/features/Receipts/receiptsService.ts:23, Comments/commentsService.ts (createComment) require a live expense
- Trigger: open a deleted expense; add a receipt or post a comment. The server uses `requireWritable(..., live: true)` and returns 404.
- Impact: upload shows a raw "Not found" style error; the comment toasts "Couldn't post" and leaves a failed pending comment.
- Confidence: high
- Fix idea: hide the uploader, Replace/Remove and the comment composer when deleted.

### [low] "Added by someone" when the creator is not in the split (including yourself)
- Where: apps/web/src/components/ExpenseDrawer.tsx:65, :75
- Trigger: in a group, record an expense paid by A and split between A and B without you. `e.users` holds only share holders, so `author` is undefined.
- Impact: your own expense reads "Added by someone".
- Confidence: high
- Fix idea: compare `e.createdBy === me.id` first, then look the name up in the group members.

### [low] Receipt upload failure after a successful save reads as "nothing was saved"
- Where: apps/web/src/components/AddExpenseModal.tsx:42-44, :64-69
- Trigger: new expense with a receipt; the create succeeds and the upload fails (network, storage error).
- Impact: only the upload error is shown. Cancel then warns "Discard this expense? What you typed will be lost" although it is saved, so the user may add it again.
- Confidence: high
- Fix idea: when `mine` is set, say "Expense saved, receipt not attached" and close without the discard warning.

### [low] An open edit form goes falsely dirty when the expense changes underneath it
- Where: apps/web/src/components/AddExpenseModal.tsx:91-93 (`initial` rebuilt every render); apps/web/src/components/ExpenseComposer.tsx:74
- Trigger: open Edit; a live-sync refetch brings someone else's change.
- Impact: Cancel asks "Discard your changes?" though nothing was typed; the form keeps the old values and Save is bound to conflict.
- Confidence: high
- Fix idea: freeze `initial` in state inside the composer and warn when `updatedAt` moves.

### [low] A receipt picked in the composer cannot be removed
- Where: apps/web/src/components/ExpenseComposer.tsx:161
- Trigger: attach the wrong photo in Add or Edit.
- Impact: it can only be replaced; the only way to save without it is to discard the form.
- Confidence: high
- Fix idea: add a remove button that sets the receipt to null.

### [low] Pending rows name group members who are not friends "Someone"
- Where: packages/api-client/src/react/pending.ts:44, :69 (users = me + friends), :89 (`users: old.users`)
- Trigger: offline or slow add/edit whose payer is a non-friend group member, or an edit that changes the payer to someone not on the old version.
- Impact: the row reads "Someone paid" until it syncs, or indefinitely if it failed.
- Confidence: high
- Fix idea: also pass group members, and merge old.users with the new users.

### [low] A long `?q=` in the URL produces an error with a useless retry
- Where: apps/web/src/views/AllExpensesView.tsx:19, :36; packages/validator/src/expenses.ts:71
- Trigger: open `/expenses?q=` followed by more than 100 characters.
- Impact: the server returns 400; the page says "Check your connection and try again" and Retry can never succeed.
- Confidence: high
- Fix idea: slice the URL value to 100 characters.

### [low] A person added in the composer can end up in the split but not in the list
- Where: apps/web/src/components/ExpenseComposer.tsx:65; apps/web/src/components/ComposerContext.tsx:35, :71
- Trigger: submit "Add person", then tick another friend chip before the request returns.
- Impact: the stale `friendIds` overwrites the ticked one, while `form.people`/`included` (functional update) keeps them: an unlisted person is in the split.
- Confidence: medium
- Fix idea: use a functional update in setFriendIds.

### [low] A failed comments load shows an empty section
- Where: apps/web/src/components/Comments.tsx:13, :31-34
- Trigger: GET comments returns 500 or the network drops.
- Impact: no error, no retry, and no "No comments yet"; it looks as if there are none.
- Confidence: high
- Fix idea: render an error line with Retry on `isError`.

### [low] Comma-decimal input becomes 10x or 100x in non-2-decimal currencies
- Where: packages/core/src/settle.ts:27-28 (`sanitizeAmountInput`), used by the composer amount and split inputs
- Trigger: expense in KWD (3 decimals) on a keyboard whose decimal key is a comma; type "1,5". The comma is stripped as a thousands separator. Shares mode in a JPY or KWD expense does the same ("1,5" gives 15 shares).
- Impact: 15 KWD (or 15 shares) instead of 1.5; decimals cannot be entered with that key. The field shows "15", so it is visible but easy to miss.
- Confidence: high
- Fix idea: strip commas only when followed by exactly three digits in pasted text; otherwise treat a typed comma as the decimal point where the field allows decimals.

## Checked
AllExpensesView, ExpenseList, ExpenseRow, ExpenseDrawer, AddExpenseModal, ExpenseComposer, ComposerContext, PayerPicker,
SplitEditor, ReceiptPanel, ReceiptUploader, Comments, Dialog, DatePicker, Select, Overlays, AppShell, useQueryParam,
api-client queries/mutations/offline/pending/keys/client/endpoints/sync, core expenseForm/money/display/dates, and the
MoneyText, CategoryTile, PageHeader, EmptyState, OfflineBanner, Segmented/Chip, sw.js, and the
server list/get/update/delete/restore, comment and receipt paths the client relies on.
Line numbers verified against the current working tree (uncommitted changes included). No tests were run.
