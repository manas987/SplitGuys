# x-expense-form: packages/core/src/expenseForm.ts and form helpers (core to API body, web and mobile forms)

### [high] Mobile edit: changing "who" and then changing back keeps the other group/people in the form
- Where: apps/mobile/src/features/expenses/ExpenseFormScreen.tsx:62
- Trigger: Edit an expense in group G. Pick group H (or remove the G chip), then pick G again. `withKey === firstKey` again, so the effect returns `f ?? ...`, and `f` is still the form built for H / no group (its `groupId` and `people`). Same with a non-group expense: remove a friend chip and add the same friend back in the same order.
- Impact: The UI chips show G, but Save sends H's groupId and members, so the expense silently moves to another group. In the non-group/remove-chip case `people` stays without the friend: Save is blocked, or with several friends the re-added one is dropped from the split.
- Confidence: high (traced)
- Fix idea: return `f` only when `f` was built for this key (keep the last built key in a ref), not whenever the key equals the first one.

### [high] A second edit of an expense, made before the first one synced, silently reverts the first
- Where: apps/web/src/components/AddExpenseModal.tsx:29,92; apps/mobile/src/app/expenses/[id]/edit.tsx:9-14; packages/api-client/src/react/offline.ts:88-94
- Trigger: Offline (or on a slow connection, since `fire()` closes the form at once) edit the amount from 10 to 20 and save. Reopen Edit: the form is prefilled from the cached expense (10; queued edits are only overlaid on lists, not on the detail query). Change only the description and save.
- Impact: Edit 1 lands, `rebaseEdits` moves edit 2's `baseUpdatedAt` to the new version, so edit 2 passes the stale check and writes amount 10 back. No STALE_EDIT, no toast.
- Confidence: high
- Fix idea: prefill the edit form from the latest queued `updateExpense` input for that id (or block editing while one is pending).

### [medium] People who join the group after the form opened show in the split but their values are ignored
- Where: packages/core/src/expenseForm.ts:113 (`filled` filters `f.people`); apps/web/src/components/ExpenseComposer.tsx:48-55 (live `members`) with `form` frozen at :41; apps/mobile/src/features/expenses/ExpenseFormScreen.tsx:58-68 (effect only on `[ready, withKey]`) with live `people` passed to SplitSheet at :179
- Trigger: Open Add expense with cached group data (or while someone joins); the refetch adds member D to the rows. In Shares mode give D 1 share (A and B have 1 each) and save.
- Impact: D's input is shown but dropped: the expense is saved split A/B only. Exact/percent modes show an unexplained mismatch, and `leftover` also skips D.
- Confidence: high for the code path; the trigger needs a membership change or stale cache
- Fix idea: merge the live member ids into `form.people` when they change.

### [medium] Web edit of a group expense with a departed member: they are invisible, and "Paid by" shows the wrong person
- Where: apps/web/src/components/AddExpenseModal.tsx:90; apps/web/src/components/ExpenseComposer.tsx:50; apps/web/src/components/PayerPicker.tsx:12-13
- Trigger: A member settles up and leaves; open Edit on an old expense they paid. `form.payer`/`included` still hold their id but `members` (current group members) does not, so the native select shows its first option and the split list omits them.
- Impact: The UI says someone else paid and shows a split that is not what will be sent. Saving even a description fix closes the modal with "Changes saved", then fails server-side ("Everyone in the expense must be a group member") with nothing in the form to explain it. Mobile names them and warns instead.
- Confidence: high
- Fix idea: union `existing.users` into `members` for the edit group, and show the same "left the group" hint as mobile.

### [medium] Mobile edit: adding or removing a person resets payer, split and kept multi-payers
- Where: apps/mobile/src/features/expenses/ExpenseFormScreen.tsx:65-66
- Trigger: Edit an expense paid by Bob with an exact split; add one friend (or switch group).
- Impact: The form is rebuilt from `newForm`: payer becomes me, split becomes equal among everyone, `kept` is lost. Changing only "who" and saving moves the whole payment from Bob to me (web `toggleFriend` preserves payer and split).
- Confidence: high
- Fix idea: in edit mode carry over payer (if still present), splitType, values and the surviving included ids.

### [low] Switching group while editing silently re-denominates the amount
- Where: apps/web/src/components/ExpenseComposer.tsx:61; apps/mobile/src/features/expenses/ExpenseFormScreen.tsx:64
- Trigger: Edit a 1500 JPY expense and move it to a group whose default currency is USD.
- Impact: The amount string stays "1500" and is saved as $1,500.00; only the small currency chip changes. (Intentional for new expenses, risky for existing ones.)
- Confidence: medium
- Fix idea: in edit mode keep the expense's currency when the group changes.

### [low] Comma-decimal percentages are mangled when the currency has no 2 decimals
- Where: apps/web/src/components/SplitEditor.tsx:45; apps/mobile/src/features/expenses/SplitSheet.tsx:59; packages/core/src/settle.ts:26-28
- Trigger: JPY expense, percent split, comma-locale keyboard: type "12,5". The currency's thousands rule is applied to the percent field, the comma is dropped and it becomes "125".
- Impact: A decimal percent can't be typed; "2,5" silently becomes 25 (caught only by the 100% total check).
- Confidence: high
- Fix idea: pass the currency code to `sanitizeAmountInput` only for money fields (exact/adjustment).

### [low] Mobile: toggling a person off and on again drops an imported expense's several payers
- Where: apps/mobile/src/features/expenses/SplitSheet.tsx:28; packages/core/src/expenseForm.ts:230
- Trigger: Edit a legacy multi-payer expense with an equal split; untick and re-tick someone. `included` is appended at the end, so `moneyKey` (order-sensitive) no longer matches.
- Impact: Nothing changed visually, but Save collapses it to one payer (a note does say so). Web keeps member order.
- Confidence: high (narrow: only legacy equal-split multi-payer rows)
- Fix idea: compare `included` sorted in `moneyKey`, or toggle in `people` order.
