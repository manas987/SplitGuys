# m-expense-edit: Mobile edit expense (apps/mobile/src/app/expenses/[id]/edit.tsx and what it uses)

Full second pass with repo access restored; line numbers checked against the working tree. Traced in code, nothing run.
Paths: EFS = apps/mobile/src/features/expenses/ExpenseFormScreen.tsx.

### [critical] Changing "who" and then changing it back saves with the other group's / a reduced set of people
- Where: EFS:54-55, 62 (`if (expense && withKey === firstKey) return f ?? ...`)
- Trigger: (a) edit an expense in group G1, pick group G2 in "With you and", let it load, pick G1 again. The effect returns the current form, which was rebuilt for G2 (groupId G2, G2 members). The chip shows G1; Save moves the expense into G2 with a G2 split. (b) Non-group with friends A, B: tap B's chip to remove it, add B back. The key equals the first key again, so the form keeps people [me, A]; the chips show A and B and Save drops B. With a single friend, remove and re-add leaves people [me] and Save stays disabled with the friend visibly selected.
- Impact: expense silently moved to another group, or a participant silently dropped; wrong people's balances change.
- Confidence: high
- Fix idea: take the early return only while the form still belongs to the current context (else restore `base.current` when withKey returns to firstKey).

### [high] A second edit made before the first one syncs silently reverts the first
- Where: apps/mobile/src/app/expenses/[id]/edit.tsx:9 (useExpense is the server cache only, packages/api-client/src/react/queries.ts:79); packages/api-client/src/react/offline.ts:87-95 (rebaseEdits)
- Trigger: offline, edit an expense's notes and save. Tap Edit again on the detail screen (still shows the old notes), change the amount, save. On reconnect edit 1 applies, rebaseEdits moves edit 2's baseUpdatedAt to the new version, and edit 2 (a full replace) is accepted.
- Impact: the note change is lost with no 409 and no message. Same while online if Edit is reopened before the first save is confirmed.
- Confidence: high
- Fix idea: seed the edit form from the latest pending updateExpense input for this id.

### [high] A failed edit leaves the row stuck for good: it cannot be opened, deleted or dismissed, and Retry repeats the 409
- Where: apps/mobile/src/features/expenses/ExpenseRow.tsx:20, 28, 48; apps/mobile/src/ui/SyncStatus.tsx:50 (dismiss is offered for comments only); packages/api-client/src/react/pending.ts applyPending (edit rows replace the saved row)
- Trigger: an instant or offline edit is rejected (STALE_EDIT, or 422 because someone left meanwhile). The list row now shows the rejected values with "Couldn't save · tap to retry". Tapping resends the same variables, including the same stale baseUpdatedAt, so STALE_EDIT fails every time.
- Impact: in expense lists the row permanently shows values the server never accepted; tap only retries and swipe-delete is disabled. Failed writes are persisted (gcTime Infinity), so it survives restarts.
- Confidence: high
- Fix idea: give failed edit/delete rows a Dismiss action, and offer no Retry for STALE_EDIT.

### [medium] The form freezes on a stale cached copy, so an instant save says "Changes saved" and is then rejected
- Where: EFS:62 (`f ?? formFromExpense`, never refreshed), EFS:115-121; edit.tsx:11 renders as soon as cached data exists
- Trigger: open Edit while the cached copy is older than the server's (someone else edited it and the refetch has not landed). The refetch arrives while typing but the form keeps the old baseUpdatedAt. Save closes at once with "Changes saved", then the server answers STALE_EDIT.
- Impact: the user is told it saved; a later conflict toast (app/_layout.tsx:74) is the only correction, the typed changes are not applied, and they end up in the stuck row above.
- Confidence: high
- Fix idea: rebuild an untouched form when `expense.updatedAt` changes (warn if touched); say "Saving" rather than "Changes saved".

### [medium] Tapping the already-selected split tab wipes everything typed
- Where: apps/mobile/src/ui/Segmented.tsx:22 (calls onChange even when the value is unchanged); apps/mobile/src/features/expenses/SplitSheet.tsx:37; packages/core/src/expenseForm.ts:223-226 (switchSplit resets values)
- Trigger: edit an exact, %, shares or adjustment split, open the split sheet and tap the current mode's tab (e.g. "Exact" while on Exact).
- Impact: all per-person amounts are cleared (shares reset to 1 each, which still validates and can be saved as an even split).
- Confidence: high
- Fix idea: `if (o.value === value) return;` in Segmented (or in switchSplit).

### [medium] A group expense involving someone who left cannot be saved when split by amounts, % or shares
- Where: EFS:77 (`gone` checks form.included); packages/core/src/expenseForm.ts:251, 260-263 (`included` stays all people for exact/percent/shares); SplitSheet.tsx:40-54 (no checkbox in those modes)
- Trigger: edit an exact-split group expense where one person on it has since left. Clearing their value does not remove them from `included`.
- Impact: "X left the group. Take them out of the split to save." with no control that does it; the only way is switching to Equal, unticking, switching back and retyping every amount.
- Confidence: high
- Fix idea: for exact/percent/shares, treat a person as involved only when `values[id]` is non-blank (or they are payer).

### [medium] "Discard changes" during a save with a receipt does not discard anything
- Where: EFS:70-73, 123-125; offline.ts:81-84 (NetworkError retried up to 12 times)
- Trigger: attach a receipt, press Save while the server is unreachable or slow. The button spins, possibly for minutes. Press X and confirm "Discard changes? What you typed will be lost."
- Impact: the mutation stays queued and is applied anyway; `done` (EFS:100-113) still runs after the screen is gone and toasts "Changes saved".
- Confidence: high
- Fix idea: once `sent`, do not show the discard prompt (leave, saying it is still saving).

### [low] Edit spins forever when the expense's group cannot be loaded
- Where: apps/mobile/src/features/expenses/usePeople.ts:36-40 (`ready: !!group.data`, group.error ignored); EFS:75
- Trigger: a person who has left the group (still on the expense, so the detail screen shows Edit) taps Edit: the group request fails. Also offline with that group never cached, or any server error on it.
- Impact: an endless "Loading" with no message or retry.
- Confidence: high
- Fix idea: return group.error from usePeople and show ErrorState.

### [low] Attaching a receipt while editing silently replaces the existing one
- Where: EFS:169-173 (ignores `expense.receipt`)
- Trigger: edit an expense that already has a receipt. The card reads "Add a receipt / Photo of the bill"; pick a photo and save.
- Impact: the old receipt is replaced with no indication one existed.
- Confidence: high
- Fix idea: title it "Replace receipt" when `expense.receipt` is set.

### [low] Imported multi-payer expense: choosing the shown payer does not make them the only payer
- Where: packages/core/src/expenseForm.ts:230-232, 268; apps/mobile/src/features/expenses/PayerSheet.tsx onPress
- Trigger: A paid 6, B paid 4; the chip shows "Paid by A". Open the payer sheet and tap A (meaning A paid it all). `payer` is unchanged, so `kept` still matches and both payers are saved. Picking B then A restores the match too.
- Impact: the explicit correction is ignored (only the caption hints at it).
- Confidence: high
- Fix idea: any tap in PayerSheet clears `kept`.

### [low] Percent and shares inputs treat commas according to the expense currency
- Where: SplitSheet.tsx onChangeText (passes form.currencyCode for every mode); packages/core/src/settle.ts:26-30
- Trigger: a JPY or KWD expense split by %, on a keyboard with a comma decimal key: "2,5" has its comma dropped and becomes "25".
- Impact: the percentage is silently ten times what was typed (the sum check then shows "over", but nothing explains why).
- Confidence: high
- Fix idea: do not pass the currency code for percent and shares.

## Checked with no finding
Dark-mode colours of the form, sheets, radio, checkboxes, date grid and category tiles (theme tokens throughout); keyboard handling in Screen and Sheet; DateSheet month shifting and value sync; receipt pick/remove and upload-failure toast; discard prompt on back gesture; double-tap Save (`sent` ref); STALE_EDIT on the receipt path (stays on the form with the message); multi-payer keep for text-only edits; loading/error states of the route itself.
