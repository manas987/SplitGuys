# web-group-detail: web page /groups/[id] and everything it renders

Line numbers verified against the working tree (uncommitted changes included) on 2026-12-23.

### [high] "Settle" on a debt between two other members opens "That balance is already settled"
- Where: apps/web/src/components/GroupBalances.tsx:57-70 (Settle on every debt); packages/core/src/settle.ts:43 (`groupSettleDebts` keeps only debts involving me); apps/web/src/components/SettleUpModal.tsx:56,62,117
- Trigger: Balances tab, debt "Bob owes Carol", I am Alice, click Settle.
- Impact: the preset is not in the options, so `gone` is true: the modal falsely says the balance is settled and shows my own debts (or just "Done"). The payment the button offers can't be recorded, although POST /payments allows any two members.
- Confidence: high
- Fix idea: include the preset debt in the options (or show Settle only on rows involving me).

### [high] A rejected expense write is stuck in the list for good: it can't be dismissed, opened or edited
- Where: apps/web/src/components/ExpenseList.tsx:57 (failed row's only action is `retryWrite`); apps/web/src/components/PendingWrites.tsx:39 (dismiss lists only `kind === "comment"`); packages/api-client/src/react/offline.ts:78,253 (error writes kept and persisted); packages/api-client/src/react/pending.ts:85,89 (`applyPending`)
- Trigger: any permanent 4xx: STALE_EDIT after an offline edit; 422 when deleting an expense involving someone who left (B-36); delete or edit in a deleted group. Also a save with a receipt that fails 422: the modal shows the error, but the failed mutation also stays as a row, and it remains after the corrected save.
- Impact: an edit row shows my rejected values over the server's; a failed delete shows the expense struck through as "Deleted"; a failed add is a ghost row. Tapping only re-sends the same body, which fails again. The real expense can't be opened from the list, despite the STALE_EDIT text "Reopen it to see the latest". Survives reload.
- Confidence: high
- Fix idea: give failed expense rows a Discard action (`dismissWrite`) and let failed edit/delete rows open the server expense.

### [medium] Rejected settle-up is invisible on the Balances tab after "Payment recorded"
- Where: apps/web/src/components/SettleUpModal.tsx:92-93 (`pay.fire` then success toast); apps/web/src/app/providers.tsx:14 and packages/api-client/src/react/offline.ts:98 (`watchConflicts` covers STALE_EDIT only)
- Trigger: the other person records the same payment just before I press Record payment (422 OVERPAYMENT), with me on the Balances tab, where the Settle buttons are.
- Impact: toast says "Payment recorded", then nothing; the only failure mark is a row on the Expenses tab.
- Confidence: high
- Fix idea: toast failed queued writes globally, next to watchConflicts.

### [medium] Delete and Restore failures in the expense drawer are silent
- Where: apps/web/src/components/ExpenseDrawer.tsx:90,101 (`restore.mutate` and `del.mutate` have no `onError`; same for the Undo restore)
- Trigger: Restore an expense whose participant has since left (422); Delete one that would change a departed member's balance (422).
- Impact: the spinner stops and nothing else happens; the reason is never shown (a failed restore leaves no row at all).
- Confidence: high
- Fix idea: `onError: (e) => toast(e.message)` on all three.

### [medium] A failed refetch or next-page load replaces cached content with "Something went wrong"
- Where: apps/web/src/views/GroupView.tsx:35; apps/web/src/components/ExpenseList.tsx:47
- Trigger: scroll to page 2 and that request returns 500 twice; or a live-sync/focus refetch hits a 500 or a dead connection while `navigator.onLine` is true.
- Impact: all loaded rows (or the whole group page) vanish. TanStack sets `error` for next-page failures while keeping data, so InfiniteSentinel's "Couldn't load more · Retry" is never reachable. Contradicts the offline-first cache.
- Confidence: high
- Fix idea: show ErrorState only when `q.error && !q.data`.

### [medium] A background refetch error while editing destroys the form and typed changes
- Where: apps/web/src/components/AddExpenseModal.tsx:81-82
- Trigger: edit modal open, a live-sync ping or tab focus refetches the expense, and it fails (500/network).
- Impact: the composer unmounts; after recovery it remounts from the stored values and the typed edits are gone, with no discard prompt.
- Confidence: high
- Fix idea: `existing.error && !existing.data`.

### [medium] A member who appears while the composer is open is shown but silently left out of exact/percent/shares splits
- Where: apps/web/src/components/ExpenseComposer.tsx:41,48 (`members` follows the live group, `form.people` is fixed at mount); packages/core/src/expenseForm.ts:112-113,208,214 (iterate `f.people`)
- Trigger: open Add expense (stale cache, or someone joins by link meanwhile), choose Shares, give the new member 2.
- Impact: their value is ignored: shares mode saves a split without them; exact/percent keeps saying "X left" although the rows add up.
- Confidence: high
- Fix idea: sync `form.people` when the group's member list changes.

### [medium] Editing an expense that involves a former member: they are hidden in the form but still in the split
- Where: apps/web/src/components/AddExpenseModal.tsx:90 (`people` = current group members only); SplitEditor/PayerPicker render only `members`
- Trigger: C shared an equal-split expense, settled, left; A edits only the description.
- Impact: C is invisible yet still in `included` (preview amounts don't add up to the total; an ex-payer leaves the payer select blank). Save always fails 422 "Everyone in the expense must be a group member", as a stuck row (see above). Exact mode drops C's value and shows an unexplained "X left".
- Confidence: high
- Fix idea: list former participants as labelled rows and block edit with a clear reason.

### [medium] While an edit is unconfirmed, the drawer and a second edit use the old version
- Where: apps/web/src/components/ExpenseDrawer.tsx:49 and AddExpenseModal.tsx:29,92 (`useExpenseMaybe` ignores pending writes); packages/api-client/src/react/offline.ts:69,88 (cache updated only on success)
- Trigger: offline, rename an expense; the drawer reopens showing the old name; Edit again and change the amount. Or online: reopen Edit before the first save returns and save after it lands.
- Impact: offline, `rebaseEdits` lets the second edit overwrite the first and the rename is lost. Online, saving gets STALE_EDIT "changed by someone else" for my own change.
- Confidence: high
- Fix idea: apply pending edits to the detail query (or `setQueryData` optimistically) before building the form.

### [medium] Expenses in a deleted group still offer Edit, Delete, comment and receipt actions, all of which fail
- Where: apps/web/src/components/ExpenseDrawer.tsx:67-113 (gates only on `e.deletedAt`; ReceiptPanel:111 and Comments:113 shown for deleted expenses too)
- Trigger: open a deleted group, tap an expense, Delete (or Edit and Save).
- Impact: 404 from `requireWritable`; Delete shows no message and leaves a permanent "Deleted · Couldn't save" row. Comment/receipt on any deleted expense also 404s.
- Confidence: high
- Fix idea: make the drawer read-only when the group or expense is deleted.

### [low] Pressing N on a group page opens Add expense with no group
- Where: apps/web/src/components/Overlays.tsx:19, unlike apps/web/src/components/AppShell.tsx:16-21 (`useOpenAdd` passes groupId)
- Trigger: on /groups/:id press N.
- Impact: "No group" composer; the user can record a non-group expense by mistake.
- Confidence: high
- Fix idea: share `useOpenAdd`.

### [low] Changing the group in Edit silently changes the currency and keeps the number
- Where: apps/web/src/components/ExpenseComposer.tsx:61 (`switchGroup`)
- Trigger: edit an INR 500 expense and move it to a USD group (also: pick a currency before the group when adding).
- Impact: it becomes $500.00 unless the user notices the currency pill.
- Confidence: high
- Fix idea: keep the currency when editing or once the user has picked it.

### [low] An attached receipt can't be removed from the web composer
- Where: apps/web/src/components/ExpenseComposer.tsx:161 (`ReceiptUploader`, no clear control); apps/web/src/components/AddExpenseModal.tsx:42-45 (`requestClose`)
- Trigger: attach a file, change your mind; or the upload keeps failing after the expense saved.
- Impact: every Save re-uploads; the only exit is Cancel, which claims "What you typed will be lost" even when the expense is already saved.
- Confidence: high
- Fix idea: add a remove button; reword the prompt once `mine` is set.

### [low] Invite button may fail to open the share sheet or copy on Safari
- Where: apps/web/src/components/InviteLink.tsx:12-16,24
- Trigger: iOS Safari, slow invite request, so the user activation from the tap has expired.
- Impact: share and copy are rejected; only a 15 s toast with the raw URL.
- Confidence: medium
- Fix idea: fetch the link beforehand, or show it in a dialog with its own Copy button.

### [low] Pending rows name non-friend group members "Someone"
- Where: packages/api-client/src/react/pending.ts:62,69 (`users` = me + friends)
- Trigger: add an expense paid by a group member who isn't my friend.
- Impact: the row reads "Someone paid ₹X" until confirmed (permanently if it failed).
- Confidence: high
- Fix idea: also take names from cached group members.
